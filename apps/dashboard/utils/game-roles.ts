// Per-game role helpers (added with migration 0014).
//
// Role precedence:
//   1. org:admin           → implicit owner-level on every game in the org
//   2. game_role 'owner'   → full access (settings + tokens + members + delete)
//   3. game_role 'editor'  → full access except member management + delete
//   4. game_role 'viewer'  → read-only across the board
//   5. no row              → no access (UI typically just hides the game)
//
// Personal workspace (orgRole === null) auto-elevates the workspace owner
// to admin via getOwnerContext, so the orgRole === null path here is treated
// as admin.
//
// These helpers are pure functions over (orgRole, gameRole) — call sites
// resolve gameRole via `getGameMembership(gameId, userId)` from @playkit/db.

import { getGameMembership, type GameRole } from "@playkit/db"

export type { GameRole }

export const ROLE_LABEL_KEY: Record<GameRole, string> = {
  owner: "gameRoles.owner",
  editor: "gameRoles.editor",
  viewer: "gameRoles.viewer",
}

const isAdmin = (orgRole: string | null | undefined): boolean =>
  orgRole === "org:admin" || orgRole == null

/** Can the user see this game at all? (admin always; otherwise needs a row) */
export function canViewGameWithRole(
  orgRole: string | null | undefined,
  gameRole: GameRole | null,
): boolean {
  if (isAdmin(orgRole)) return true
  return gameRole !== null
}

/** Can the user edit settings / configure / monetize on this game? */
export function canEditGameWithRole(
  orgRole: string | null | undefined,
  gameRole: GameRole | null,
): boolean {
  if (isAdmin(orgRole)) return true
  return gameRole === "owner" || gameRole === "editor"
}

/** Can the user manage members (invite / change role / remove)? */
export function canManageMembersWithRole(
  orgRole: string | null | undefined,
  gameRole: GameRole | null,
): boolean {
  if (isAdmin(orgRole)) return true
  return gameRole === "owner"
}

/** Can the user delete this game? */
export function canDeleteGameWithRole(
  orgRole: string | null | undefined,
  gameRole: GameRole | null,
): boolean {
  if (isAdmin(orgRole)) return true
  return gameRole === "owner"
}

/**
 * Can the user transfer this game OUT of the current workspace?
 *
 * Stricter than delete: only `org:admin` of the source workspace (or the
 * sole owner of a personal workspace, which `isAdmin` treats equivalently)
 * can move billing, tokens, and team access between orgs. A per-game
 * `owner` role isn't enough — that role manages the game inside the org,
 * not the org's relationship to it.
 *
 * The destination workspace has no such constraint: any workspace the
 * caller is a member of can receive a transfer (see _actions.ts), since
 * org-level perms in the destination are independent of org-level perms
 * in the source.
 */
export function canTransferGameWithRole(
  orgRole: string | null | undefined,
): boolean {
  return isAdmin(orgRole)
}

/** Can the user mint a new developer token for this game? */
export function canCreateGameTokenWithRole(
  orgRole: string | null | undefined,
  gameRole: GameRole | null,
): boolean {
  if (isAdmin(orgRole)) return true
  return gameRole === "owner" || gameRole === "editor"
}

/**
 * Can the user revoke a specific token?
 * - admin / game owner: any token in the game
 * - editor: only tokens they created themselves
 * - viewer: never
 */
export function canRevokeGameTokenWithRole(
  orgRole: string | null | undefined,
  gameRole: GameRole | null,
  tokenCreatedBy: string | null | undefined,
  userId: string,
): boolean {
  if (isAdmin(orgRole)) return true
  if (gameRole === "owner") return true
  if (gameRole === "editor") return tokenCreatedBy === userId
  return false
}

/**
 * Convenience: resolve `gameRole` from the DB, then test edit access.
 * Use only when you don't already have the membership row cached.
 */
export async function canEditGame(
  gameId: string,
  userId: string,
  orgRole: string | null | undefined,
): Promise<boolean> {
  if (isAdmin(orgRole)) return true
  const role = await getGameMembership(gameId, userId)
  return canEditGameWithRole(orgRole, role)
}

/** Same as canEditGame but for member-management actions. */
export async function canManageMembers(
  gameId: string,
  userId: string,
  orgRole: string | null | undefined,
): Promise<boolean> {
  if (isAdmin(orgRole)) return true
  const role = await getGameMembership(gameId, userId)
  return canManageMembersWithRole(orgRole, role)
}
