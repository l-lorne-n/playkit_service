-- 0030 down: re-add token_type, backfilled from the id prefix.
--
-- The recreated column cannot recover the legacy 'external' distinction (every
-- row becomes developer/player by prefix), which is harmless — post-B8 nothing
-- reads token_type. Restores the column + indexes so the pre-0029 schema works.

ALTER TABLE tokens ADD COLUMN IF NOT EXISTS token_type varchar(50) NOT NULL DEFAULT 'external';
UPDATE tokens SET token_type = CASE WHEN id LIKE 'dev-%' THEN 'developer' ELSE 'player' END;
CREATE INDEX IF NOT EXISTS idx_tokens_type ON tokens USING btree (token_type);
CREATE INDEX IF NOT EXISTS idx_tokens_user_type_game_channel
  ON tokens USING btree (user_uuid, token_type, game_id, channel);
