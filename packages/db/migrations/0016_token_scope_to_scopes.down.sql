-- Rollback for 0016: scopes (text[]) -> scope (text)
--
-- Picks the first array element back into the single column. This is lossy
-- for any rows that legitimately stored multiple atom scopes via the
-- Advanced picker — those tokens would be silently downgraded to "first
-- listed scope only" if you rolled back after such tokens existed in
-- production. Inspect the tokens table before running this if you've been
-- on 0016 for a while; the cardinality check below would tell you whether
-- there's any multi-scope data at risk.
--
--   SELECT count(*) FROM tokens WHERE cardinality(scopes) > 1;

BEGIN;

ALTER TABLE tokens ADD COLUMN IF NOT EXISTS scope text;
UPDATE tokens
SET    scope = scopes[1]
WHERE  cardinality(scopes) > 0;

DROP INDEX IF EXISTS idx_tokens_scopes;
ALTER TABLE tokens DROP COLUMN IF EXISTS scopes;

CREATE INDEX IF NOT EXISTS idx_tokens_scope
  ON tokens(scope)
  WHERE scope IS NOT NULL;

COMMIT;
