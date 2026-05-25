-- Drop the dead "model unlock" feature columns from model_provider_groups.
--
-- requires_unlock / unlock_price_usd were part of an earlier per-model paywall
-- design that was never shipped end-to-end. The catalog migration removes the
-- last writers; readers default the values to false/null, so dropping is safe.
--
-- Metadata-only change, no table rewrite.

ALTER TABLE model_provider_groups DROP COLUMN IF EXISTS requires_unlock;
ALTER TABLE model_provider_groups DROP COLUMN IF EXISTS unlock_price_usd;
