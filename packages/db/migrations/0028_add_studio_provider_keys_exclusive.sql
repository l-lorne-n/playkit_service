-- BYOK exclusive mode: when true, models whose official first-party provider is
-- this key's provider run ONLY on the studio's key — the runtime does NOT fall
-- back to the platform pool if the studio key fails. Default false preserves the
-- existing prefer-then-fallback behavior. Additive only: new column, no backfill.

ALTER TABLE studio_provider_keys
  ADD COLUMN IF NOT EXISTS exclusive boolean DEFAULT false NOT NULL;
