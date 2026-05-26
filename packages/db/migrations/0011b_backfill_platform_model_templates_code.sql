-- Backfill `code` on platform_model_templates from `${model_name}@${provider}` for ACTIVE rows only.
--
-- Why "active only" (deleted_at IS NULL):
-- Historical soft-deleted rows can carry duplicate (model_name, provider) combos —
-- e.g. admins historically updated pricing by inserting a new row + soft-deleting
-- the old one instead of UPDATE-in-place. There can be multiple soft-deleted rows
-- with the same `model_name + provider`. We do NOT want those to share a non-NULL
-- catalog code (which is meant to be unique), and we don't need them to: routing
-- and reconciliation always filter `deleted_at IS NULL`, so soft-deleted anchors
-- never participate in catalog lookups.
--
-- Active rows get the catalog code; soft-deleted rows keep code=NULL. The UNIQUE
-- INDEX over `code` permits multiple NULLs (standard SQL semantics), so
-- soft-deleted dupes are inert.
--
-- The catalog generator runs the same JOIN in TypeScript and refuses to emit this
-- migration if active-row (g.model_name, t.provider) is not unique — that's the
-- pre-flight gate; this file is generated, not hand-edited.

-- 1. Backfill active rows only.
UPDATE platform_model_templates t
SET code = g.model_name || '@' || t.provider
FROM model_provider_groups g
WHERE t.group_id = g.id AND t.code IS NULL AND t.deleted_at IS NULL;

-- 2. Partial-state recovery: an earlier (now-fixed) version of this migration
-- backfilled all rows including soft-deleted ones and SET NOT NULL. Drop NOT NULL
-- (idempotent: no-op if already nullable) and clear codes on soft-deleted rows
-- so the UNIQUE INDEX below can succeed.
ALTER TABLE platform_model_templates ALTER COLUMN code DROP NOT NULL;
UPDATE platform_model_templates SET code = NULL WHERE deleted_at IS NOT NULL;

-- 3. UNIQUE INDEX over code. Multiple NULLs are allowed under standard SQL UNIQUE
-- semantics, so soft-deleted rows with code=NULL don't conflict with each other.
CREATE UNIQUE INDEX IF NOT EXISTS platform_model_templates_code_unique ON platform_model_templates(code);
CREATE INDEX IF NOT EXISTS idx_platform_model_templates_code ON platform_model_templates(code);
