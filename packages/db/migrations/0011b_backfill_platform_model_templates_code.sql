-- Backfill `code` on platform_model_templates from `${model_name}@${provider}`.
--
-- Two preconditions verified pre-flight on staging (see scripts/generate-catalog.ts):
--   1. Zero rows have group_id IS NULL — every active template belongs to a group,
--      so the (g.model_name, t.provider) lookup never misses.
--   2. (g.model_name, t.provider) is unique across active rows (the catalog
--      binding code is by definition unique); the UNIQUE constraint below would
--      fail noisily otherwise.
--
-- The catalog generator runs the same JOIN in TypeScript and refuses to emit
-- this migration if either precondition is violated, so a successful generator
-- run is the gate; this file is generated, not hand-edited.

UPDATE platform_model_templates t
SET code = g.model_name || '@' || t.provider
FROM model_provider_groups g
WHERE t.group_id = g.id AND t.code IS NULL;

-- After backfill, every row must have code. Lock the constraint.
-- SET NOT NULL is idempotent (no-op if already NOT NULL).
ALTER TABLE platform_model_templates ALTER COLUMN code SET NOT NULL;
-- CREATE UNIQUE INDEX IF NOT EXISTS = UNIQUE constraint + index in one idempotent statement.
CREATE UNIQUE INDEX IF NOT EXISTS platform_model_templates_code_unique ON platform_model_templates(code);
CREATE INDEX IF NOT EXISTS idx_platform_model_templates_code ON platform_model_templates(code);
