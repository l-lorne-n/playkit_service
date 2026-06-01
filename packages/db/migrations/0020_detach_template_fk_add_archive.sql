-- Workstream B1: detach model_usage / generation_tasks from the
-- platform_model_templates FK anchor, and stand up cold-storage archive tables.
--
-- Both tables already carry model_name + provider as self-describing columns;
-- template_id (the uuid FK) is redundant and nothing JOINs it. Its only reader,
-- getTemplateUsageStats, is removed in the same change. Dropping these two
-- RESTRICT FKs is the prerequisite for dropping platform_model_templates
-- (migration 0021).
--
-- Ordering: this migration must apply BEFORE/with the code that stops writing
-- template_id (it makes the column nullable first, so a NULL insert is legal).

-- 1. Drop the RESTRICT FKs to the anchor table.
ALTER TABLE model_usage DROP CONSTRAINT IF EXISTS model_usage_template_id_fkey;
ALTER TABLE generation_tasks DROP CONSTRAINT IF EXISTS fk_gt_template;

-- 2. template_id becomes a plain, optional audit column (new rows stop writing it).
ALTER TABLE model_usage ALTER COLUMN template_id DROP NOT NULL;
ALTER TABLE generation_tasks ALTER COLUMN template_id DROP NOT NULL;

-- 3. The template_id indexes only served the removed template-stats query.
DROP INDEX IF EXISTS idx_model_usage_template_id;
DROP INDEX IF EXISTS idx_model_usage_template_created;

-- 4. Cold-storage archive tables: same columns (now nullable template_id), no FK,
--    no indexes. Old rows are moved here by scripts/archive-old-model-usage.ts and
--    are never updated. Created AFTER the ALTERs so LIKE copies the nullable shape.
CREATE TABLE IF NOT EXISTS model_usage_archive (LIKE model_usage INCLUDING DEFAULTS);
CREATE TABLE IF NOT EXISTS generation_tasks_archive (LIKE generation_tasks INCLUDING DEFAULTS);
