-- 0028: backfill tokens.scopes[] for legacy empty-scope rows from the id prefix
--
-- Migration 0016 moved tokens.scope (single text) -> tokens.scopes (text[]) and
-- left rows whose old `scope` was NULL/'' as scopes = ARRAY[]::text[].
--
-- The gateway now AUTHORIZES off scopes (resolveScopes / tokenAllows), so an
-- empty-scope token would resolve to NO permissions and 403. Every token id
-- carries a durable kind prefix (dev- / player-), so we can reconstruct the
-- intended bundle WITHOUT reading the (now deprecated) token_type column:
--   id LIKE 'dev-%'  -> ARRAY['developer:full']
--   otherwise        -> ARRAY['player:play']
-- @playkit/auth/scopes#expandBundle unfolds these bundle literals at
-- enforcement time, so behaviour is byte-for-byte equivalent to today.
--
-- Idempotent: only touches rows whose scopes array is empty. The runtime
-- tokenAllows() already applies this same prefix fallback in-memory, so this
-- migration is belt-and-suspenders — it makes the DB the source of truth and
-- lets the eventual token_type column drop (0029) be safe.
--
-- Production note: single full-table UPDATE on tokens (only empty-scope rows).
-- At O(>1M) rows, chunk the UPDATE by id ranges.

UPDATE tokens
SET scopes = ARRAY[
  CASE WHEN id LIKE 'dev-%' THEN 'developer:full' ELSE 'player:play' END
]
WHERE cardinality(scopes) = 0;
