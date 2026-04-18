-- Migration: Add channel_default_models and user_model_favorites tables
-- Date: 2026-04-18
-- Description: Two new tables for the Studio AI feature.
--   - channel_default_models: per-channel default AI model selections
--   - user_model_favorites: user-starred models (global, cross-channel)
--
-- Backward compatibility:
--   These are purely additive (CREATE TABLE). The old DeveloperPortal
--   does not reference these tables and will continue to work unchanged.
--   The developer_logs table is NOT dropped — it stays in the database
--   even though PlayKit-Services no longer reads from it, so the old
--   portal's writes to it continue to succeed.

-- 1. channel_default_models
CREATE TABLE IF NOT EXISTS channel_default_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL,
  capability VARCHAR(32) NOT NULL,
  model_group_id UUID NOT NULL,
  model_name VARCHAR(255) NOT NULL,
  set_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT channel_default_models_channel_id_fkey
    FOREIGN KEY (channel_id) REFERENCES games(id) ON DELETE CASCADE,
  CONSTRAINT channel_default_models_model_group_id_fkey
    FOREIGN KEY (model_group_id) REFERENCES model_provider_groups(id) ON DELETE CASCADE,
  CONSTRAINT channel_default_models_capability_check
    CHECK (capability::text = ANY (ARRAY['text', 'image', 'voice', '3d']::text[]))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_channel_default_models_channel_cap
  ON channel_default_models (channel_id, capability);
CREATE INDEX IF NOT EXISTS idx_channel_default_models_channel
  ON channel_default_models (channel_id);
CREATE INDEX IF NOT EXISTS idx_channel_default_models_group
  ON channel_default_models (model_group_id);

-- 2. user_model_favorites
CREATE TABLE IF NOT EXISTS user_model_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(255) NOT NULL,
  model_name VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_model_favorites_user_model
  ON user_model_favorites (user_id, model_name);
CREATE INDEX IF NOT EXISTS idx_user_model_favorites_user
  ON user_model_favorites (user_id);
