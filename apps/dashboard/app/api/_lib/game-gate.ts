import { NextResponse } from "next/server"
import { getGameById, getGameMembership, type Game } from "@playkit/db"
import { hasScope, type Scope } from "@playkit/auth/scopes"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"

/**
 * Platform-level staff bypass. These PlayKit operator roles see across every
 * tenant — orthogonal to the per-org/per-game scope catalog. Routes that need
 * to allow staff to operate on any game pass `userRole` and we short-circuit
 * to allow before consulting per-tenant scopes.
 */
export function isPlatformAdmin(userRole: string): boolean {
  return (
    userRole === "administrator" ||
    userRole === "super_admin" ||
    userRole === "creator"
  )
}

function gameNotFoundResponse() {
  return NextResponse.json(
    { error: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND), code: ERROR_CODES.GAME_NOT_FOUND },
    { status: 404 },
  )
}

function statusForbidden(code: typeof ERROR_CODES[keyof typeof ERROR_CODES], message: string) {
  return NextResponse.json({ error: message, code }, { status: 403 })
}

export type GameGateOk = {
  ok: true
  game: Game
  /** True when the caller bypassed scopes via platform-staff role. */
  platformAdmin: boolean
}

export type GameGateFail = { ok: false; response: NextResponse }

/**
 * Loads a game and gates access via `@playkit/auth/scopes`. Bundles the four
 * things every API handler in this directory needs to do anyway:
 *
 *   1. Fetch the game (scoped to the caller's workspace unless they're
 *      platform staff)
 *   2. Bail with 404 if the game doesn't exist or belongs to another tenant
 *   3. Check the action scope (game:read / game:edit / game:delete / ...)
 *   4. When `requireModifiable` is true, additionally reject suspended /
 *      hosted games — platform staff bypass this too
 *
 * Returns a discriminated union: caller does `if (!g.ok) return g.response`
 * then uses `g.game` and `g.platformAdmin`.
 */
export async function gateGameAccess(args: {
  gameId: string
  userId: string
  userRole: string
  ownerId: string
  orgRole: string | null
  scope: Scope
  /** Extra check: reject if game.is_suspended or game.is_hosted (write ops). */
  requireModifiable?: boolean
}): Promise<GameGateOk | GameGateFail> {
  const platformAdmin = isPlatformAdmin(args.userRole)
  const game = platformAdmin
    ? await getGameById(args.gameId)
    : await getGameById(args.gameId, args.ownerId)
  if (!game) return { ok: false, response: gameNotFoundResponse() }

  if (!platformAdmin) {
    const gameRole = await getGameMembership(args.gameId, args.userId)
    const allowed = hasScope(
      { userId: args.userId, orgRole: args.orgRole, gameRole },
      args.scope,
      { gameId: args.gameId },
    )
    if (!allowed) return { ok: false, response: gameNotFoundResponse() }

    if (args.requireModifiable) {
      if (game.is_suspended) {
        return {
          ok: false,
          response: statusForbidden(
            ERROR_CODES.GAME_SUSPENDED,
            "Game is suspended. Cannot perform this operation.",
          ),
        }
      }
      if (game.is_hosted) {
        return {
          ok: false,
          response: statusForbidden(
            ERROR_CODES.GAME_HOSTED,
            "Game is hosted by the platform. Cannot perform this operation.",
          ),
        }
      }
    }
  }

  return { ok: true, game, platformAdmin }
}
