-- Stage 5: Final DB slim of the AI-model catalog tables.
--
-- After this migration:
--   - `platform_model_templates` is reduced to an FK anchor with
--     (id, code, created_at, deleted_at). Every business field that used to
--     live here (model_name, provider, base_url, pricing, capability flags,
--     models.dev anchors, etc.) is owned by the code-defined catalog in
--     `packages/db/src/model-catalog/`. routing-table.ts surfaces the
--     projected runtime shape; admin edits go through PR + Redis overrides.
--   - `model_provider_groups` is dropped entirely. Grouping is implicit in
--     the catalog (one Model in `model-catalog/models/*.ts` aggregates its
--     bindings); there is no DB row to mutate at runtime.
--   - The dead "model unlock" feature tables (title_model_unlocks /
--     pending_model_unlocks) are dropped — they reference
--     model_provider_groups via FK and were never finished shipping.
--   - channel_default_models is dropped — superseded by model_reroutes /
--     default_model_mappings. Stage-0 migration 0005 already drops it; we
--     repeat IF EXISTS so a DB that skipped 0005 still lands here clean.
--
-- Single-direction migration. The user has captured a pgdump before running
-- this on prod; there is no rollback in this file.

-- ===========================================================================
-- Step 1 — drop the BEFORE UPDATE trigger that touches `updated_at`.
-- ===========================================================================
-- The trigger function references NEW.updated_at; once we DROP COLUMN
-- updated_at it would error "record 'new' has no field 'updated_at'" on
-- every UPDATE to the table (e.g. reconcile.ts soft-deleting orphan rows).
-- The function isn't shared with any other table, so drop it too.

DROP TRIGGER IF EXISTS trigger_update_platform_model_templates_updated_at
  ON platform_model_templates;
DROP FUNCTION IF EXISTS update_platform_model_templates_updated_at();

-- ===========================================================================
-- Step 2 — drop dead-feature tables that block dropping model_provider_groups.
-- ===========================================================================
-- title_model_unlocks / pending_model_unlocks have FKs into
-- model_provider_groups (ON DELETE CASCADE). Their feature was killed in
-- Stage 0 (commit 4e4f0b0). channel_default_models is the same story, killed
-- in 0005. Drop them all so DROP TABLE model_provider_groups doesn't fail.

DROP TABLE IF EXISTS title_model_unlocks;
DROP TABLE IF EXISTS pending_model_unlocks;
DROP TABLE IF EXISTS channel_default_models;

-- ===========================================================================
-- Step 3 — drop FK + indexes that tie platform_model_templates to MPG.
-- ===========================================================================
-- DROP TABLE on the referenced table would auto-drop the FK, but we drop it
-- here first to keep error messages clean if MPG drop is ever staged
-- separately, and to make the intent explicit.

ALTER TABLE platform_model_templates
  DROP CONSTRAINT IF EXISTS platform_model_templates_group_id_fkey;
DROP INDEX IF EXISTS idx_platform_model_templates_group;

-- ===========================================================================
-- Step 4 — drop the model_provider_groups table itself.
-- ===========================================================================

DROP TABLE IF EXISTS model_provider_groups;

-- ===========================================================================
-- Step 5 — drop business columns from platform_model_templates.
-- ===========================================================================
-- Every column the Drizzle schema currently declares that is NOT one of
-- (id, code, created_at, deleted_at). Listed exhaustively against schema.ts
-- as of commit a111738; IF EXISTS keeps the migration idempotent against
-- DBs that ran 0009 (which already dropped some legacy unlock columns).
--
-- Indexes/check-constraints whose definition references a dropped column
-- are auto-removed by Postgres along with the column.

ALTER TABLE platform_model_templates
  DROP COLUMN IF EXISTS model_name,
  DROP COLUMN IF EXISTS corresponding_model_name,
  DROP COLUMN IF EXISTS provider,
  DROP COLUMN IF EXISTS base_url,
  DROP COLUMN IF EXISTS api_key,
  DROP COLUMN IF EXISTS is_active,
  DROP COLUMN IF EXISTS updated_at,
  DROP COLUMN IF EXISTS billing_enabled,
  DROP COLUMN IF EXISTS billing_mode,
  DROP COLUMN IF EXISTS model_description,
  DROP COLUMN IF EXISTS series,
  DROP COLUMN IF EXISTS model_type,
  DROP COLUMN IF EXISTS key_reference,
  DROP COLUMN IF EXISTS icon,
  DROP COLUMN IF EXISTS size_validation_mode,
  DROP COLUMN IF EXISTS size_validation_max_width,
  DROP COLUMN IF EXISTS size_validation_max_height,
  DROP COLUMN IF EXISTS size_validation_multiplier,
  DROP COLUMN IF EXISTS size_validation_enum,
  DROP COLUMN IF EXISTS size_aspect_ratio_map,
  DROP COLUMN IF EXISTS is_recommended,
  DROP COLUMN IF EXISTS speed,
  DROP COLUMN IF EXISTS usd_cost_per_call,
  DROP COLUMN IF EXISTS input_cost_usd_per_mtok,
  DROP COLUMN IF EXISTS output_cost_usd_per_mtok,
  DROP COLUMN IF EXISTS group_id,
  DROP COLUMN IF EXISTS weight,
  DROP COLUMN IF EXISTS supports_image_input,
  DROP COLUMN IF EXISTS max_input_images,
  DROP COLUMN IF EXISTS is_multimodal_text_model,
  DROP COLUMN IF EXISTS context_window,
  DROP COLUMN IF EXISTS max_output_tokens,
  DROP COLUMN IF EXISTS supports_reasoning,
  DROP COLUMN IF EXISTS supports_tool_call,
  DROP COLUMN IF EXISTS supports_structured_output,
  DROP COLUMN IF EXISTS models_dev_provider_id,
  DROP COLUMN IF EXISTS models_dev_model_id,
  DROP COLUMN IF EXISTS models_dev_snapshot;

-- ===========================================================================
-- Step 6 — drop residual indexes/check-constraints that referenced columns
-- already gone (defensive; Postgres auto-removed most, but a couple of name
-- variants are worth NOOPing through IF EXISTS).
-- ===========================================================================

ALTER TABLE platform_model_templates
  DROP CONSTRAINT IF EXISTS check_key_or_reference;
DROP INDEX IF EXISTS idx_platform_model_templates_active;
DROP INDEX IF EXISTS idx_platform_model_templates_key_reference;
DROP INDEX IF EXISTS idx_platform_model_templates_series;
DROP INDEX IF EXISTS idx_platform_model_templates_size_validation;
DROP INDEX IF EXISTS idx_platform_models_recommended;

-- ===========================================================================
-- Step 7 — make `code` NOT NULL + UNIQUE if 0011a/b haven't already.
-- ===========================================================================
-- Live anchor rows must have a non-null code at this point — reconcile.ts
-- INSERTs ON CONFLICT (code) DO NOTHING. If the column wasn't backfilled
-- yet (e.g. staging that skipped 0011b), this will fail loud and the
-- operator must run 0011b first. That's intentional.

ALTER TABLE platform_model_templates
  ALTER COLUMN code SET NOT NULL;

-- The unique constraint is required for ON CONFLICT (code) to work; idempotent.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conrelid = 'platform_model_templates'::regclass
       AND conname = 'platform_model_templates_code_key'
  ) THEN
    ALTER TABLE platform_model_templates
      ADD CONSTRAINT platform_model_templates_code_key UNIQUE (code);
  END IF;
END $$;

-- Btree index on code stays (we keep idx_platform_model_templates_code; not
-- redundant with the UNIQUE constraint because the UNIQUE is also btree but
-- naming convention separates the two — leave both).

-- ===========================================================================
-- Final shape:
--
--   platform_model_templates(
--     id          uuid PK DEFAULT gen_random_uuid(),
--     code        text NOT NULL UNIQUE,
--     created_at  timestamptz DEFAULT CURRENT_TIMESTAMP,
--     deleted_at  timestamptz
--   )
--
-- FKs into id from model_usage.template_id (ON DELETE RESTRICT) and
-- generation_tasks.template_id (ON DELETE RESTRICT) are preserved — they
-- did not reference any of the dropped columns.
-- ===========================================================================
