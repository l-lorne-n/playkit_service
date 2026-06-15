import { NextResponse } from "next/server"
import { type Game } from "@playkit/db"
import { type Scope } from "@playkit/auth/scopes"
import { requireGameAccess, toAccessResponse } from "@/utils/access"

/**
 * Thin wrapper over the central confirmer in `@/utils/access`.
 *
 * `gateGameAccess` predates the central confirmer and a number of route
 * handlers call it with pre-resolved identity. It now delegates to
 * {@link requireGameAccess} so all per-game gating runs through one engine,
 * while keeping the original `{ ok, game, platformAdmin } | { ok, response }`
 * shape so existing callers stay unchanged.
 *
 * `platformRoles: null` preserves the original behaviour: the platform-role
 * floor stays the caller's responsibility (callers still run
 * `requirePlatformRole` before this gate), so this wrapper itself adds no floor.
 *
 * New code should prefer calling {@link requireGameAccess} directly — it
 * self-resolves identity and drops the requirePlatformRole + getOwnerContext
 * boilerplate.
 */

export type GameGateOk = {
  ok: true
  game: Game
  /** True when the caller bypassed scopes via platform-staff role. */
  platformAdmin: boolean
}

export type GameGateFail = { ok: false; response: NextResponse }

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
  const result = await requireGameAccess(args.gameId, args.scope, {
    requireModifiable: args.requireModifiable,
    platformRoles: null,
  })
  if (!result.ok) return { ok: false, response: toAccessResponse(result) }
  return { ok: true, game: result.game, platformAdmin: result.platformAdmin }
}
