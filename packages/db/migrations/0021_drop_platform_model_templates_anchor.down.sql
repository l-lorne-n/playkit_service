-- Revert 0021: recreate the slim anchor table (schema only).
-- NOTE: the anchor ROWS cannot be restored — they were maintained by the now-
-- deleted reconcile pass from the catalog. After re-creating the table you must
-- also revert 0020 (re-add the FKs) in the correct order, and any rows written
-- with NULL/dangling template_id since 0020 will block re-adding the FK.

CREATE TABLE IF NOT EXISTS platform_model_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  code text,
  created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  deleted_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS platform_model_templates_code_unique
  ON platform_model_templates (code);
CREATE INDEX IF NOT EXISTS idx_platform_model_templates_code
  ON platform_model_templates USING btree (code);
CREATE INDEX IF NOT EXISTS idx_platform_model_templates_deleted_at
  ON platform_model_templates USING btree (deleted_at) WHERE deleted_at IS NULL;
