-- Add catalog binding `code` column to platform_model_templates.
--
-- Pairs with 0011b (backfill + UNIQUE). Splitting "add column" and "add UNIQUE"
-- into two files keeps the schema evolution legible: 0011a opens the door,
-- 0011b loads the data and locks the constraint.
--
-- Why text (vs varchar)? The DB doesn't enforce a max length on catalog
-- binding codes — defineModel/defineProvider already constrain the inputs to
-- the format `${modelName}@${providerId}`, and modelName/providerId limits are
-- enforced in code. Using text avoids a future ALTER if a longer name appears.

ALTER TABLE platform_model_templates ADD COLUMN IF NOT EXISTS code text;
-- NOT NULL + UNIQUE deferred to 0011b after backfill, so we can't try to
-- insert NULLs into a UNIQUE-constrained column on existing rows.
