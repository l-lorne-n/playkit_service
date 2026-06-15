-- 0029: drop the deprecated tokens.token_type column
--
-- token_type is now fully decoupled (B8): the gateway authorizes off scopes, all
-- query filters/guards use the durable dev-/player- id prefix, and mint no longer
-- writes the column.
--
-- ⚠️ DEPLOY ORDERING: this migration MUST be applied together with the code that
-- removes token_type from the drizzle schema (packages/db/src/schema/schema.ts)
-- and the Token type (packages/db/src/types.ts). drizzle `.select()` enumerates
-- the schema columns, so running this against a database whose DEPLOYED code
-- still defines token_type would make every token read fail with
-- "column token_type does not exist". Ship the code, then run this.

DROP INDEX IF EXISTS idx_tokens_type;
DROP INDEX IF EXISTS idx_tokens_user_type_game_channel;
ALTER TABLE tokens DROP COLUMN IF EXISTS token_type;
