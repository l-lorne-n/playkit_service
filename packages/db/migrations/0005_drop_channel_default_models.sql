-- Drop the channel_default_models table.
-- This table was never read by apps/api; SDK requests use platform-level
-- default_model_mappings / model_reroutes instead.  The dashboard AI Studio
-- no longer writes to it either.
DROP TABLE IF EXISTS channel_default_models;
