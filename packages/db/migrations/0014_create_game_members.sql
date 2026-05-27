-- 0014: per-game collaboration + role model
--
-- Adds the `game_members` table so a game can have explicit per-user roles
-- (owner / editor / viewer). Replaces the prior coarse "same org → see all
-- games, owners-only via game.user_id" model.
--
-- Org admins are implicitly elevated (handled in dashboard code via
-- canEditGame / canManageGameMembers etc.), so the table does not need to
-- enumerate org admins.
--
-- Backfill: every existing game.user_id becomes the game's 'owner'. Games
-- with NULL user_id (none expected, since column is NOT NULL) are skipped.

CREATE TABLE IF NOT EXISTS game_members (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id      uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id      text NOT NULL,                       -- Clerk user_xxx
  game_role    text NOT NULL,                       -- 'owner' | 'editor' | 'viewer'
  invited_by   text NOT NULL,                       -- user_xxx who granted membership
  invited_at   timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT game_members_role_check
    CHECK (game_role IN ('owner', 'editor', 'viewer')),
  CONSTRAINT game_members_unique
    UNIQUE (game_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_game_members_user_id ON game_members(user_id);
CREATE INDEX IF NOT EXISTS idx_game_members_game_id ON game_members(game_id);

-- Backfill: every existing game's creator becomes owner. ON CONFLICT no-op
-- so re-running this migration on an environment that already ran it is safe.
INSERT INTO game_members (game_id, user_id, game_role, invited_by, invited_at)
SELECT
  id,
  user_id,
  'owner',
  user_id,
  COALESCE(created_at, now())
FROM games
WHERE user_id IS NOT NULL AND deleted_at IS NULL
ON CONFLICT (game_id, user_id) DO NOTHING;
