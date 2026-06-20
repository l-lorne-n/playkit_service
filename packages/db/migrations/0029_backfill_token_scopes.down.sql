-- 0029 down: nothing structural to undo.
--
-- 0029 is a forward-only data backfill (fills empty tokens.scopes[] from the id
-- prefix). It cannot be cleanly reversed: afterwards we can no longer tell which
-- rows were originally empty vs. legitimately carrying exactly
-- ARRAY['developer:full'] / ARRAY['player:play']. The runtime tolerates either
-- state (tokenAllows falls back to the id prefix), so leaving the data in place
-- is safe. Intentionally a no-op.
SELECT 1;
