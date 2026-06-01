-- Revert 0020. NOTE: re-adding NOT NULL + the FK only succeeds if NO rows were
-- written with a NULL/dangling template_id after 0020 applied (i.e. before the
-- new code deployed). After real traffic, a clean restore is not possible.

DROP TABLE IF EXISTS generation_tasks_archive;
DROP TABLE IF EXISTS model_usage_archive;

CREATE INDEX IF NOT EXISTS idx_model_usage_template_id
  ON model_usage USING btree (template_id);
CREATE INDEX IF NOT EXISTS idx_model_usage_template_created
  ON model_usage USING btree (template_id, created_at DESC);

ALTER TABLE model_usage ALTER COLUMN template_id SET NOT NULL;
ALTER TABLE generation_tasks ALTER COLUMN template_id SET NOT NULL;

ALTER TABLE model_usage
  ADD CONSTRAINT model_usage_template_id_fkey
  FOREIGN KEY (template_id) REFERENCES platform_model_templates(id) ON DELETE RESTRICT;
ALTER TABLE generation_tasks
  ADD CONSTRAINT fk_gt_template
  FOREIGN KEY (template_id) REFERENCES platform_model_templates(id) ON DELETE RESTRICT;
