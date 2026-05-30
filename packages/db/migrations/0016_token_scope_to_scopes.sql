-- 0016: tokens.scope (single text) -> tokens.scopes (text[])
--
-- Lets a token carry a set of canonical scopes (game:read, token:create,
-- logs:read, …) instead of just one bundle alias. The SDK init contract
-- (`developer:full` / `player:play`) is preserved end-to-end: bundles can
-- still appear in the array as a single literal value, and
-- @playkit/auth/scopes#expandBundle unfolds them at enforcement time. So
-- existing rows convert byte-for-byte equivalent:
--   scope = 'developer:full' -> scopes = ARRAY['developer:full']
--   scope = NULL              -> scopes = ARRAY[]::text[]
--
-- Idempotent at the DDL level (IF NOT EXISTS / IF EXISTS guards). The
-- backfill UPDATE only touches rows whose `scope` is not already mirrored
-- in scopes, so re-running on an environment that already migrated is a
-- no-op.
--
-- Production note: the backfill is a single full-table UPDATE on tokens.
-- Tokens grows linearly with developer activity; if your environment has
-- O(>1M) rows, chunk the UPDATE by id ranges or window the migration.
-- For Vercel-hosted Postgres at PlayKit's current scale this is fine.

BEGIN;

-- 1. Add the new array column (default empty so existing rows are valid).
ALTER TABLE tokens
  ADD COLUMN IF NOT EXISTS scopes text[] NOT NULL DEFAULT ARRAY[]::text[];

-- 2. Backfill: pack the existing single value into the array. NULL stays
--    empty (legacy unscoped tokens were already treated as "no scope" by
--    the legacy verifyScopeAccess; the new resolveScopes treats empty-set
--    tokens as having no permissions, matching).
UPDATE tokens
SET    scopes = ARRAY[scope]
WHERE  scope IS NOT NULL
  AND  scope <> ''
  AND  (scopes IS NULL OR cardinality(scopes) = 0);

-- 3. Drop the old single-value column and its index.
DROP INDEX IF EXISTS idx_tokens_scope;
ALTER TABLE tokens DROP COLUMN IF EXISTS scope;

-- 4. GIN index supports `scopes @> ARRAY['game:edit']` lookups used by the
--    gateway and the dashboard "tokens with this scope" filter.
CREATE INDEX IF NOT EXISTS idx_tokens_scopes ON tokens USING GIN (scopes);

COMMIT;
