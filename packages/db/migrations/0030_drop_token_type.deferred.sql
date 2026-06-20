-- 0030 (deferred): drop the deprecated tokens.token_type column
--
-- token_type is now fully decoupled (B8): the gateway authorizes off scopes, all
-- query filters/guards use the durable dev-/player- id prefix, and mint no longer
-- writes the column.
--
-- This file is deliberately excluded from the default db:migrate command.
-- Apply it only after every old application instance has been drained and the
-- compatibility release has been observed in production. The runner requires
-- ALLOW_DESTRUCTIVE_MIGRATIONS=1 and an explicit db:migrate:drop-token-type.

DROP INDEX IF EXISTS idx_tokens_type;
DROP INDEX IF EXISTS idx_tokens_user_type_game_channel;
ALTER TABLE tokens DROP COLUMN IF EXISTS token_type;
