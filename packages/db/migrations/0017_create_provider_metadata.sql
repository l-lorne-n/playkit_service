-- DB-side metadata for the Edge Config `provider_keys` item.
--
-- Edge Config stores only the ciphertext array per provider; this table holds
-- the operator-facing names (provider label + a name per ciphertext index).
-- Splitting it like this lets us evolve the metadata schema (rename, audit,
-- expiry, owner) without touching the runtime-hot Edge Config payload, and
-- keeps Vercel Dashboard users from being able to attach human-readable
-- labels to specific keys (they only see opaque ciphertext arrays there).
--
-- key_names is intentionally a positional jsonb array (NOT a row-per-key
-- table) because index i in this array always corresponds to index i in the
-- Edge Config keys[] array. Splice operations stay single-step.

CREATE TABLE provider_metadata (
  provider_id  text PRIMARY KEY,
  label        text,
  key_names    jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT NOW(),
  updated_at   timestamptz NOT NULL DEFAULT NOW()
);
