-- model_usage.game_id is FK -> games.id with ON DELETE CASCADE. Direct API calls
-- (developer tokens with no associated game) had nothing valid to put here, so the
-- billing recorder fell back to the all-zero UUID, which violates the FK because no
-- such row exists in `games`. Result: every direct-API request silently lost its
-- billing row AND its wallet charge (charge runs after the failing insert).
--
-- Make game_id nullable so "no game" is representable. Mirrors unified_transactions.game_id
-- which is already nullable for the same reason.
--
-- Metadata-only change (no table rewrite), safe online.

ALTER TABLE model_usage ALTER COLUMN game_id DROP NOT NULL;
