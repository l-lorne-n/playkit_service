-- Migration: 033-migrate-templates-to-groups.sql
-- Description: Migrate existing platform_model_templates to model_provider_groups
-- This creates a group for each unique model_name and associates templates with their groups
-- Author: Claude
-- Date: 2025-01-02

-- Step 1: Create a group for each unique model_name in platform_model_templates that doesn't have a group
INSERT INTO model_provider_groups (model_name, model_type, description, enable_failover, is_active)
SELECT DISTINCT ON (t.model_name)
  t.model_name,
  t.model_type,
  CASE
    WHEN t.model_description IS NULL THEN NULL
    WHEN jsonb_typeof(t.model_description::jsonb) = 'object' THEN t.model_description::jsonb->>'en'
    ELSE t.model_description::text
  END as description,
  true as enable_failover,
  t.is_active
FROM platform_model_templates t
WHERE t.group_id IS NULL
  AND t.deleted_at IS NULL
ORDER BY t.model_name, t.created_at ASC
ON CONFLICT (model_name) DO NOTHING;

-- Step 2: Associate templates with their corresponding groups
UPDATE platform_model_templates t
SET
  group_id = g.id,
  weight = 100,
  updated_at = NOW()
FROM model_provider_groups g
WHERE t.model_name = g.model_name
  AND t.group_id IS NULL
  AND t.deleted_at IS NULL
  AND g.deleted_at IS NULL;

-- Step 3: Verify the migration
DO $$
DECLARE
  orphan_count INTEGER;
  group_count INTEGER;
  template_count INTEGER;
BEGIN
  -- Count orphaned templates (should be 0 after migration)
  SELECT COUNT(*) INTO orphan_count
  FROM platform_model_templates
  WHERE group_id IS NULL AND deleted_at IS NULL;

  -- Count groups created
  SELECT COUNT(*) INTO group_count
  FROM model_provider_groups
  WHERE deleted_at IS NULL;

  -- Count templates with groups
  SELECT COUNT(*) INTO template_count
  FROM platform_model_templates
  WHERE group_id IS NOT NULL AND deleted_at IS NULL;

  RAISE NOTICE 'Migration complete:';
  RAISE NOTICE '  - Groups created/existing: %', group_count;
  RAISE NOTICE '  - Templates with groups: %', template_count;
  RAISE NOTICE '  - Orphaned templates: %', orphan_count;

  IF orphan_count > 0 THEN
    RAISE WARNING 'There are still % templates without groups!', orphan_count;
  END IF;
END $$;
