-- Admin model-management additions:
--
-- platform_model_templates:
--   * models_dev_provider_id / models_dev_model_id  — persistent anchor pair,
--     pinned by admin when selecting a models.dev candidate. Enables O(1) upstream
--     lookup instead of re-running fuzzy string matching every time a sheet opens.
--   * models_dev_snapshot                            — JSON snapshot of the upstream
--     field values at last sync time. Used by the admin list to flag drift
--     (context_window != snapshot.contextWindow, cost drift, etc.) without
--     re-fetching models.dev for every row.
--
-- i18n for `description` and `model_description` is stored JSON-in-text directly on
-- the existing text columns — no schema change here. (Downstream readers that render
-- the plain string will need follow-up adaptation; tracked separately.)
--
-- All new columns are nullable. No existing rows or consumers are affected.

ALTER TABLE platform_model_templates
  ADD COLUMN IF NOT EXISTS models_dev_provider_id varchar(100),
  ADD COLUMN IF NOT EXISTS models_dev_model_id    varchar(200),
  ADD COLUMN IF NOT EXISTS models_dev_snapshot    jsonb;
