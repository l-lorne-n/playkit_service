-- Extract any remaining inline api_key values into provider_keys rows.
--
-- The catalog (post-Stage-1) references credentials by `provider_keys (provider, key_name)`
-- via the providers/<id>.ts `keyRef` field. Templates that still carry an inline `api_key`
-- column value (legacy) must be moved into provider_keys before the routing-table cutover
-- in Stage 3, otherwise their SDK calls will have no key.
--
-- Idempotency: this migration is a no-op on environments where all templates already use
-- key_reference (true on staging today). On any environment that still has inline keys,
-- it moves the ciphertext as-is into provider_keys and points key_reference at it.
--
-- SECURITY: ciphertext is moved verbatim. There is NO decryption / re-encryption anywhere.
-- The encryption envelope (KMS-wrapped DEK + ciphertext) is opaque to SQL and must stay so.
--
-- Conflict handling: key_name = 'imported-' || substring(id::text, 1, 8) is deterministic
-- and collision-free in practice (UUID prefix). ON CONFLICT DO NOTHING is defensive for
-- accidental re-runs (the UPDATE in the second statement is also already-idempotent because
-- it filters on api_key IS NOT NULL).

INSERT INTO provider_keys (provider, key_name, encrypted_api_key, is_active)
SELECT
  provider,
  'imported-' || substring(id::text, 1, 8),
  api_key,
  COALESCE(is_active, true)
FROM platform_model_templates
WHERE api_key IS NOT NULL
ON CONFLICT (provider, key_name) DO NOTHING;

-- Redirect templates with inline keys to their freshly inserted provider_keys row.
-- The CHECK constraint `check_key_or_reference` requires NULL/NOT-NULL XOR between
-- api_key and key_reference; this single UPDATE flips both columns atomically.
UPDATE platform_model_templates
SET
  key_reference = provider || ':imported-' || substring(id::text, 1, 8),
  api_key = NULL
WHERE api_key IS NOT NULL;
