-- BYOK: per-studio (owner_id) encrypted provider keys. When a request's
-- game.owner_id has an active key for a model's official first-party provider,
-- the runtime serves that model with the studio's key instead of our pool.
-- Additive only: new table, no column changes, no backfill.

CREATE TABLE IF NOT EXISTS studio_provider_keys (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  owner_id          text NOT NULL,                 -- games.owner_id scope (user_xxx | org_xxx)
  provider          varchar(100) NOT NULL,         -- catalog provider id of the official binding
  encrypted_api_key text NOT NULL,                 -- AES-GCM (encryptApiKey), same format as provider_keys
  is_active         boolean DEFAULT true NOT NULL,
  expires_at        timestamptz,                   -- optional studio-set expiry; null = never
  created_by        varchar(255) NOT NULL,         -- Clerk user who set the key (audit)
  created_at        timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at        timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- At most one ACTIVE key per (owner, provider); inactive history rows may coexist.
CREATE UNIQUE INDEX IF NOT EXISTS uq_studio_provider_keys_owner_provider_active
  ON studio_provider_keys USING btree (owner_id, provider)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_studio_provider_keys_owner_provider_active
  ON studio_provider_keys USING btree (owner_id, provider)
  WHERE is_active = true;
