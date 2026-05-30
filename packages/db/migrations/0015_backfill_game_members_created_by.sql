-- 0015: extend the 0014 backfill so games whose `created_by` differs from
-- `user_id` don't silently lose access when the dashboard switches its API
-- routes from the legacy `canManageGame(orgRole, created_by, userId)` gate
-- to the new game_members-based `hasScope(..., "game:edit")` gate.
--
-- 0014 already inserted a 'owner' row for every games.user_id. That covers
-- the common case (legacy single-user model) but not games where created_by
-- was set to a different user — e.g. games created on behalf of someone via
-- the OAuth on-behalf flow, or games whose user_id was rewritten by an
-- older createGameTransfer call but whose created_by audit field still
-- points at the original creator. Those rows would otherwise lose dashboard
-- write access when the new gate goes live.
--
-- Idempotent. ON CONFLICT (game_id, user_id) DO NOTHING means re-runs on
-- environments that already have either backfill applied are no-ops.

INSERT INTO game_members (game_id, user_id, game_role, invited_by, invited_at)
SELECT
  g.id,
  g.created_by,
  'owner',
  g.created_by,
  COALESCE(g.created_at, now())
FROM games g
WHERE g.created_by IS NOT NULL
  AND g.created_by <> ''
  AND g.deleted_at IS NULL
ON CONFLICT (game_id, user_id) DO NOTHING;
