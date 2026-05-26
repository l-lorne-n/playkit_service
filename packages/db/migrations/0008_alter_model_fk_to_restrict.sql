-- Tighten template_id FK constraints from CASCADE (or implicit NO ACTION) to explicit RESTRICT.
--
-- Rationale: model_usage and generation_tasks are billing/history tables. Cascading deletes
-- from platform_model_templates would silently destroy billing rows when an admin retires
-- a template. After this change, deleting a template is blocked at the DB layer if any
-- historical row still references it — admins must soft-delete (is_active=false) instead.
--
-- model_usage.template_id      : was ON DELETE CASCADE  -> ON DELETE RESTRICT
-- generation_tasks.template_id : was ON DELETE NO ACTION -> ON DELETE RESTRICT
--
-- Postgres has no in-place ALTER for FK action; drop + re-add is the standard idiom.
-- Metadata-only change, no table rewrite.

-- Idempotent: DROP with IF EXISTS handles re-runs (each run drops + re-adds with the same definition).
ALTER TABLE model_usage DROP CONSTRAINT IF EXISTS model_usage_template_id_fkey;
ALTER TABLE model_usage
  ADD CONSTRAINT model_usage_template_id_fkey
  FOREIGN KEY (template_id) REFERENCES platform_model_templates(id) ON DELETE RESTRICT;

ALTER TABLE generation_tasks DROP CONSTRAINT IF EXISTS fk_gt_template;
ALTER TABLE generation_tasks
  ADD CONSTRAINT fk_gt_template
  FOREIGN KEY (template_id) REFERENCES platform_model_templates(id) ON DELETE RESTRICT;
