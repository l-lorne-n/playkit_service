-- 0029: backfill tokens.scopes[] for legacy empty-scope rows from the id prefix
-- playkit:no-transaction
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
-- lets the eventual token_type column drop (0030) be safe.
--
-- The procedure commits every batch so row locks and WAL pressure are bounded.
-- The migration runner executes the marked statements outside a transaction
-- while holding a session-level advisory migration lock.

CREATE OR REPLACE PROCEDURE playkit_backfill_token_scopes_0029(batch_size integer)
LANGUAGE plpgsql
AS $$
DECLARE
  updated_count integer;
BEGIN
  LOOP
    WITH batch AS (
      SELECT id
      FROM tokens
      WHERE cardinality(scopes) = 0
      ORDER BY id
      LIMIT batch_size
      FOR UPDATE SKIP LOCKED
    )
    UPDATE tokens AS target
    SET scopes = ARRAY[
      CASE
        WHEN target.id LIKE 'dev-%' THEN 'developer:full'
        ELSE 'player:play'
      END
    ]
    FROM batch
    WHERE target.id = batch.id;

    GET DIAGNOSTICS updated_count = ROW_COUNT;
    COMMIT;
    EXIT WHEN updated_count = 0;
  END LOOP;
END;
$$;

-- playkit:statement-breakpoint
CALL playkit_backfill_token_scopes_0029(10000);

-- playkit:statement-breakpoint
DROP PROCEDURE playkit_backfill_token_scopes_0029(integer);
