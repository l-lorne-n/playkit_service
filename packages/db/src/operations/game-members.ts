// Per-game membership operations (added in migration 0014).
//
// game_members rows grant a user explicit access to a single game with a
// role (`owner` / `editor` / `viewer`). Replaces the prior "same org → see
// all org games" model. Org admins are implicitly elevated — see
// `apps/dashboard/utils/game-permissions.ts` — so they do not need rows here
// to read/edit/delete any game in their org.

import { and, eq, inArray, desc, isNull, sql } from "drizzle-orm"
import { db } from "../drizzle"
import { game_members, games, titles } from "../schema/schema"
import type { Game, GameMember, GameRole } from "../types"

/**
 * Returns a map of gameId → game_role for every game the user has explicit
 * membership on within the given owner workspace. Use when computing
 * per-game capability flags for a list response — saves N+1 lookups.
 */
export async function getGameMembershipsByUser(
  userId: string,
  ownerId: string,
): Promise<Map<string, GameRole>> {
  const rows = await db
    .select({
      gameId: game_members.game_id,
      role: game_members.game_role,
    })
    .from(game_members)
    .innerJoin(games, eq(games.id, game_members.game_id))
    .where(
      and(
        eq(game_members.user_id, userId),
        eq(games.owner_id, ownerId),
        isNull(games.deleted_at),
      ),
    )
  const out = new Map<string, GameRole>()
  for (const r of rows) {
    if (r.role === "owner" || r.role === "editor" || r.role === "viewer") {
      out.set(r.gameId, r.role as GameRole)
    }
  }
  return out
}

/** Returns the role this user has on the given game, or null if no row. */
export async function getGameMembership(
  gameId: string,
  userId: string,
): Promise<GameRole | null> {
  const rows = await db
    .select({ game_role: game_members.game_role })
    .from(game_members)
    .where(
      and(eq(game_members.game_id, gameId), eq(game_members.user_id, userId)),
    )
    .limit(1)
  if (rows.length === 0) return null
  return rows[0].game_role as GameRole
}

/** List all members of a game, oldest invited first. */
export async function listGameMembers(gameId: string): Promise<GameMember[]> {
  const rows = await db
    .select()
    .from(game_members)
    .where(eq(game_members.game_id, gameId))
    .orderBy(game_members.invited_at)
  return rows as GameMember[]
}

/**
 * Grant a user a role on a game. Idempotent: re-inviting with a different
 * role updates the role in place; same role leaves the row unchanged.
 */
export async function addGameMember(
  gameId: string,
  userId: string,
  gameRole: GameRole,
  invitedBy: string,
): Promise<GameMember> {
  const inserted = await db
    .insert(game_members)
    .values({
      game_id: gameId,
      user_id: userId,
      game_role: gameRole,
      invited_by: invitedBy,
    })
    .onConflictDoUpdate({
      target: [game_members.game_id, game_members.user_id],
      set: { game_role: gameRole, invited_by: invitedBy },
    })
    .returning()
  return inserted[0] as GameMember
}

/** Change an existing member's role. Returns false if no matching row. */
export async function updateGameMemberRole(
  gameId: string,
  userId: string,
  gameRole: GameRole,
): Promise<boolean> {
  const result = await db
    .update(game_members)
    .set({ game_role: gameRole })
    .where(
      and(eq(game_members.game_id, gameId), eq(game_members.user_id, userId)),
    )
    .returning({ id: game_members.id })
  return result.length > 0
}

/** Remove a user's access to a game. */
export async function removeGameMember(
  gameId: string,
  userId: string,
): Promise<boolean> {
  const result = await db
    .delete(game_members)
    .where(
      and(eq(game_members.game_id, gameId), eq(game_members.user_id, userId)),
    )
    .returning({ id: game_members.id })
  return result.length > 0
}

/** Count of distinct members on this game by role. */
export async function countGameMembersByRole(
  gameId: string,
): Promise<Record<GameRole, number>> {
  const rows = await db
    .select({
      role: game_members.game_role,
      count: sql<number>`count(*)::int`,
    })
    .from(game_members)
    .where(eq(game_members.game_id, gameId))
    .groupBy(game_members.game_role)
  const out: Record<GameRole, number> = { owner: 0, editor: 0, viewer: 0 }
  for (const r of rows) {
    const role = r.role as string
    if (role === "owner" || role === "editor" || role === "viewer") {
      out[role as GameRole] = Number(r.count)
    }
  }
  return out
}

/**
 * Games the user has explicit access to within an owner (org or personal).
 * Equivalent to:
 *   SELECT g.* FROM games g JOIN game_members m ON m.game_id = g.id
 *   WHERE m.user_id = $userId AND g.owner_id = $ownerId AND g.deleted_at IS NULL
 *
 * Used by TitleChannelSwitcher in "my games" mode (default for both members
 * and admins). Admins can opt into "all org games" via a switcher toggle,
 * which calls `getGamesByOwner` directly instead.
 */
export async function getGamesByMember(
  userId: string,
  ownerId: string,
): Promise<Game[]> {
  const rows = await db
    .select({ games })
    .from(game_members)
    .innerJoin(games, eq(games.id, game_members.game_id))
    .where(
      and(
        eq(game_members.user_id, userId),
        eq(games.owner_id, ownerId),
        isNull(games.deleted_at),
      ),
    )
    .orderBy(desc(games.created_at))
  return rows.map((r) => r.games as unknown as Game)
}

/**
 * Titles + their accessible games for the user. Mirrors
 * `getTitlesWithGamesByOwner` but filters games via game_members.
 *
 * @param viewMode `'my'` (default; both members and admins see only games
 *                  they explicitly joined) or `'all'` (admin override — pulls
 *                  every org game regardless of membership).
 */
export async function getTitlesWithAccessibleGames(
  ownerId: string,
  userId: string,
  viewMode: "my" | "all",
): Promise<Array<{ id: string; name: string; games: Game[]; channel_count: number }>> {
  const titlesResult = await db
    .select()
    .from(titles)
    .where(and(eq(titles.owner_id, ownerId), isNull(titles.deleted_at)))
    .orderBy(desc(titles.created_at))

  if (titlesResult.length === 0) return []

  const titleIds = titlesResult.map((t) => t.id)
  let gamesResult: Game[]
  if (viewMode === "all") {
    const rows = await db
      .select()
      .from(games)
      .where(and(inArray(games.title_id, titleIds), isNull(games.deleted_at)))
    gamesResult = rows as unknown as Game[]
  } else {
    const rows = await db
      .select({ games })
      .from(game_members)
      .innerJoin(games, eq(games.id, game_members.game_id))
      .where(
        and(
          eq(game_members.user_id, userId),
          inArray(games.title_id, titleIds),
          isNull(games.deleted_at),
        ),
      )
    gamesResult = rows.map((r) => r.games as unknown as Game)
  }

  // Sort games by channel_type priority within each title (same order as
  // getTitlesWithGamesByOwner).
  gamesResult.sort((a, b) => {
    const order = (ct: string | null | undefined) => {
      switch (ct) {
        case "standalone":
          return 1
        case "steam_release":
          return 2
        case "steam_demo":
          return 3
        case "steam_playtest":
          return 4
        default:
          return 99
      }
    }
    return order(a.channel_type) - order(b.channel_type)
  })

  const gamesByTitle = new Map<string, Game[]>()
  for (const game of gamesResult) {
    if (!game.title_id) continue
    const list = gamesByTitle.get(game.title_id) || []
    list.push(game)
    gamesByTitle.set(game.title_id, list)
  }

  return titlesResult
    .map((title) => ({
      id: title.id,
      name: title.name,
      games: gamesByTitle.get(title.id) || [],
      channel_count: gamesByTitle.get(title.id)?.length || 0,
    }))
    // In 'my' mode, drop titles where the user has no accessible games.
    .filter((t) => viewMode === "all" || t.games.length > 0)
}

// ---------------------------------------------------------------------------
// Developer-token eligibility (OAuth/device-auth consent)
// ---------------------------------------------------------------------------

/**
 * Roles that may request a developer token for a game at OAuth consent.
 * `viewer` is read-only — issuing it a developer:full token would be a
 * privilege escalation, so it is deliberately excluded.
 */
export const DEVELOPER_TOKEN_ELIGIBLE_ROLES = ["owner", "editor"] as const

const tokenEligibleGameFilter = and(
  isNull(games.deleted_at),
  eq(games.is_suspended, false),
  // createDeveloperTokenWithExpiry throws for hosted games — filter up front.
  eq(games.is_hosted, false),
)

/**
 * Every game the user may request a developer token for, across all owner
 * workspaces: explicit game_members rows (owner/editor) plus games owned by
 * the user's personal workspace. Deduped by game id; suspended / deleted /
 * platform-hosted games are excluded.
 */
export async function getDeveloperAccessibleGames(
  userId: string,
): Promise<Array<Game & { game_role: GameRole }>> {
  const memberRows = await db
    .select({ games, game_role: game_members.game_role })
    .from(game_members)
    .innerJoin(games, eq(games.id, game_members.game_id))
    .where(
      and(
        eq(game_members.user_id, userId),
        inArray(game_members.game_role, [...DEVELOPER_TOKEN_ELIGIBLE_ROLES]),
        tokenEligibleGameFilter,
      ),
    )
    .orderBy(desc(games.created_at))

  const ownedRows = await db
    .select()
    .from(games)
    .where(and(eq(games.owner_id, userId), tokenEligibleGameFilter))
    .orderBy(desc(games.created_at))

  const out = new Map<string, Game & { game_role: GameRole }>()
  for (const row of ownedRows) {
    const game = row as unknown as Game
    out.set(game.id, { ...game, game_role: "owner" })
  }
  for (const row of memberRows) {
    const game = row.games as unknown as Game
    if (!out.has(game.id)) {
      out.set(game.id, { ...game, game_role: row.game_role as GameRole })
    }
  }
  return [...out.values()]
}

/**
 * Whether the user may request a developer token for this game right now:
 * owns it personally, is an admin of the active owner workspace, or holds an
 * eligible game_members role — and the game is not deleted / suspended /
 * platform-hosted.
 */
export async function canRequestDeveloperToken(
  userId: string,
  gameId: string,
  context?: { ownerId?: string | null; orgRole?: string | null },
): Promise<boolean> {
  const rows = await db
    .select({ owner_id: games.owner_id })
    .from(games)
    .where(and(eq(games.id, gameId), tokenEligibleGameFilter))
    .limit(1)
  if (rows.length === 0) return false
  if (rows[0].owner_id === userId) return true
  if (
    context?.ownerId &&
    rows[0].owner_id === context.ownerId &&
    (context.orgRole === "org:admin" ||
      (context.orgRole == null && context.ownerId === userId))
  ) {
    return true
  }

  const role = await getGameMembership(gameId, userId)
  return role !== null && (DEVELOPER_TOKEN_ELIGIBLE_ROLES as readonly string[]).includes(role)
}
