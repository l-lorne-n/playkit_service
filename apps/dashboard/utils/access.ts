import "server-only"

import { NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import {
  getGameById,
  getGameMembership,
  getGamesByTitle,
  getTitleById,
  type Game,
  type Title,
} from "@playkit/db"
import { hasScope, requireScope, type Scope } from "@playkit/auth/scopes"
import { platformRoleAllowed, type Roles } from "@playkit/auth"
import { fail, type ActionFail } from "@playkit/console/server"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import type { OwnerContext } from "@/utils/owner"

/**
 * Central authorization confirmer for the dashboard.
 *
 * This module is the single home for "resolve the caller, decide if they may do
 * X, and hand back a denial the caller can render on any transport". It folds
 * together what used to be three divergent per-domain gates:
 *
 *   - utils/wallet-scope.ts   (transport-agnostic, honest 401/403, no staff bypass)
 *   - app/api/_lib/game-gate  (NextResponse-baked, 404-spoof, staff bypass, modifiable)
 *   - app/api/_lib/title-gate (NextResponse-baked, 404-spoof, per-game fallback)
 *
 * The permission ENGINE is unchanged — every decision still runs through
 * `@playkit/auth/scopes` (hasScope / requireScope + the ROLE_SCOPES policy
 * table). What this module unifies is the GLUE around it: identity resolution
 * (one `auth()` call), the dashboard platform-role floor, the platform-staff
 * bypass, the 404-spoof choice, and denial shaping.
 *
 * Result shape is transport-agnostic on purpose (modeled on the old
 * wallet-scope): a plain `{ ok, code, status, message }` data object plus two
 * adapters — {@link toAccessResponse} for route handlers and
 * {@link toAccessAction} for server actions — so the SAME confirmer serves
 * route handlers, server actions, and RSC loaders (which just check `!r.ok`).
 *
 * The behavioural divergences between the old gates were intentional policy, so
 * they are preserved as EXPLICIT options rather than papered over:
 *   - `hideExistence` → 404-spoof a scope denial (hide tenant resources)
 *   - `allowPlatformStaff` → honor the administrator/super_admin/creator bypass
 *   - `requireModifiable` → reject suspended / platform-hosted games
 *   - `platformRoles` → enforce the dashboard platform-role floor
 */

/** The dashboard platform-role floor: player and developer share the baseline level. */
export const DASHBOARD_ROLES: readonly Roles[] = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
]

/**
 * Platform-staff roles. These PlayKit operator roles see across every tenant —
 * orthogonal to the per-org/per-game scope catalog. When `allowPlatformStaff`
 * is set, they short-circuit the per-tenant scope check.
 */
export function isPlatformAdmin(role: string): boolean {
  return (
    role === "administrator" || role === "super_admin" || role === "creator"
  )
}

/** Resolved caller context: the owner context plus the Clerk platform role. */
export type AccessContext = OwnerContext & {
  role: Roles
  /** True when `role` is a platform-staff role (see {@link isPlatformAdmin}). */
  platformAdmin: boolean
}

/**
 * A denial. Transport-agnostic: `status` is the HTTP status, `code` is the
 * abstract `ActionFail` code, and `errorCode` (when set) is the machine
 * `ERROR_CODES` value to surface in a route-handler JSON body's `code` field.
 */
export type AccessDenial = {
  ok: false
  code: "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND"
  status: 401 | 403 | 404
  message: string
  errorCode?: string
}

export type AccessOk = { ok: true; ctx: AccessContext }
export type AccessResult = AccessOk | AccessDenial

type Identity = { ok: true; ctx: AccessContext } | AccessDenial

const unauthorized = (): AccessDenial => ({
  ok: false,
  code: "UNAUTHORIZED",
  status: 401,
  message: "Unauthorized",
})

const roleFloorDenial = (): AccessDenial => ({
  ok: false,
  code: "FORBIDDEN",
  status: 403,
  message: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED),
  errorCode: ERROR_CODES.DEVELOPER_ROLE_REQUIRED,
})

const gameNotFound = (): AccessDenial => ({
  ok: false,
  code: "NOT_FOUND",
  status: 404,
  message: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND),
  errorCode: ERROR_CODES.GAME_NOT_FOUND,
})

const titleNotFound = (): AccessDenial => ({
  ok: false,
  code: "NOT_FOUND",
  status: 404,
  message: "Title not found",
})

const scopeForbidden = (scope: Scope): AccessDenial => ({
  ok: false,
  code: "FORBIDDEN",
  status: 403,
  message: `Missing required scope: ${scope}`,
})

/**
 * Resolve the caller in a single `auth()` read (Clerk memoizes per request).
 * Returns the owner context + platform role, or a 401 denial when unauthenticated.
 */
async function resolveIdentity(): Promise<Identity> {
  const { userId, orgId, orgRole, sessionClaims } = await auth()
  if (!userId) return unauthorized()
  const role = (sessionClaims?.metadata?.role ?? "player") as Roles
  return {
    ok: true,
    ctx: {
      ownerId: orgId || userId,
      userId,
      orgId: orgId || null,
      orgRole: orgRole || null,
      isOrganization: !!orgId,
      role,
      platformAdmin: isPlatformAdmin(role),
    },
  }
}

export type RequireAccessOptions = {
  /**
   * When set, also enforce the dashboard platform-role floor: returns 403 if the
   * caller's Clerk platform role is not in this list. Omit to skip the floor —
   * this matches the legacy `wallet-scope` behaviour, where the floor (if any)
   * was applied by the caller, so RSC loaders / server actions stay unchanged.
   */
  platformRoles?: readonly Roles[]
}

/**
 * Workspace-level scope check (no per-resource membership). Self-resolves
 * identity, then runs the scope through `@playkit/auth/scopes#requireScope`.
 *
 * Honest denials (401 / 403, never 404-spoof). This is the exact generalization
 * of the old `requireWalletScope` — call it with any workspace scope:
 *
 *   const a = await requireAccess("wallet:read")
 *   if (!a.ok) return toAccessResponse(a)   // route handler
 *   if (!a.ok) return toAccessAction(a)      // server action
 *   if (!a.ok) return []                      // loader
 */
export async function requireAccess(
  scope: Scope,
  opts: RequireAccessOptions = {},
): Promise<AccessResult> {
  const id = await resolveIdentity()
  if (!id.ok) return id
  const { ctx } = id

  if (opts.platformRoles && !platformRoleAllowed(ctx.role, opts.platformRoles)) {
    return roleFloorDenial()
  }

  const denial = requireScope({ userId: ctx.userId, orgRole: ctx.orgRole }, scope)
  if (denial) {
    return { ok: false, code: "FORBIDDEN", status: 403, message: denial.message }
  }
  return { ok: true, ctx }
}

export type GameAccessOptions = {
  /** Honor the platform-staff bypass. Default true (matches the old game-gate). */
  allowPlatformStaff?: boolean
  /** 404-spoof a scope denial to hide tenant resources. Default true. */
  hideExistence?: boolean
  /** Reject suspended / platform-hosted games (write ops). Default false. */
  requireModifiable?: boolean
  /**
   * Dashboard platform-role floor. Defaults to {@link DASHBOARD_ROLES}; pass
   * `null` to skip the floor entirely.
   */
  platformRoles?: readonly Roles[] | null
}

export type GameAccessResult =
  | { ok: true; ctx: AccessContext; game: Game; platformAdmin: boolean }
  | AccessDenial

/**
 * Per-game scope check. Loads the game (owner-scoped unless platform staff),
 * resolves the caller's per-game role, and checks `scope` against it. Mirrors
 * the old `gateGameAccess`, including the 404-spoof-on-forbidden behaviour and
 * the platform-staff bypass — both now explicit options.
 */
export async function requireGameAccess(
  gameId: string,
  scope: Scope,
  opts: GameAccessOptions = {},
): Promise<GameAccessResult> {
  const allowStaff = opts.allowPlatformStaff ?? true
  const hide = opts.hideExistence ?? true
  const roles = opts.platformRoles === null ? null : opts.platformRoles ?? DASHBOARD_ROLES

  const id = await resolveIdentity()
  if (!id.ok) return id
  const { ctx } = id
  if (roles && !platformRoleAllowed(ctx.role, roles)) return roleFloorDenial()

  const staff = allowStaff && ctx.platformAdmin
  const game = staff
    ? await getGameById(gameId)
    : await getGameById(gameId, ctx.ownerId)
  if (!game) return gameNotFound()

  if (!staff) {
    const gameRole = await getGameMembership(gameId, ctx.userId)
    const allowed = hasScope(
      { userId: ctx.userId, orgRole: ctx.orgRole, gameRole },
      scope,
      { gameId },
    )
    if (!allowed) return hide ? gameNotFound() : scopeForbidden(scope)

    if (opts.requireModifiable) {
      if (game.is_suspended) {
        return {
          ok: false,
          code: "FORBIDDEN",
          status: 403,
          message: "Game is suspended. Cannot perform this operation.",
          errorCode: ERROR_CODES.GAME_SUSPENDED,
        }
      }
      if (game.is_hosted) {
        return {
          ok: false,
          code: "FORBIDDEN",
          status: 403,
          message: "Game is hosted by the platform. Cannot perform this operation.",
          errorCode: ERROR_CODES.GAME_HOSTED,
        }
      }
    }
  }

  return { ok: true, ctx, game, platformAdmin: staff }
}

export type TitleAccessOptions = {
  /** Honor the platform-staff bypass. Default true (matches the old title-gate). */
  allowPlatformStaff?: boolean
  /** Dashboard platform-role floor. Defaults to {@link DASHBOARD_ROLES}; `null` to skip. */
  platformRoles?: readonly Roles[] | null
}

export type TitleAccessResult =
  | { ok: true; ctx: AccessContext; title: Title; platformAdmin: boolean }
  | AccessDenial

/**
 * Per-title scope check. The title must belong to the caller's workspace; the
 * scope is checked first at the title/org level, then falls back to per-game
 * membership across the title's channels. Mirrors the old `gateTitleAccess`:
 * every denial is a 404 "Title not found" spoof.
 */
export async function requireTitleAccess(
  titleId: string,
  scope: Scope,
  opts: TitleAccessOptions = {},
): Promise<TitleAccessResult> {
  const allowStaff = opts.allowPlatformStaff ?? true
  const roles = opts.platformRoles === null ? null : opts.platformRoles ?? DASHBOARD_ROLES

  const id = await resolveIdentity()
  if (!id.ok) return id
  const { ctx } = id
  if (roles && !platformRoleAllowed(ctx.role, roles)) return roleFloorDenial()

  const staff = allowStaff && ctx.platformAdmin
  const title = await getTitleById(titleId)
  if (!title) return titleNotFound()
  if (!staff && title.owner_id !== ctx.ownerId) return titleNotFound()
  if (staff) return { ok: true, ctx, title, platformAdmin: true }

  if (
    hasScope({ userId: ctx.userId, orgRole: ctx.orgRole, gameRole: null }, scope)
  ) {
    return { ok: true, ctx, title, platformAdmin: false }
  }

  const games = await getGamesByTitle(titleId)
  for (const game of games) {
    const gameRole = await getGameMembership(game.id, ctx.userId)
    if (
      hasScope(
        { userId: ctx.userId, orgRole: ctx.orgRole, gameRole },
        scope,
        { gameId: game.id },
      )
    ) {
      return { ok: true, ctx, title, platformAdmin: false }
    }
  }

  return titleNotFound()
}

// ─────────────────────────────────────────────────────────────────────────────
// Transport adapters
// ─────────────────────────────────────────────────────────────────────────────

/** Render a denial as a route-handler JSON response. */
export function toAccessResponse(denial: AccessDenial): NextResponse {
  const body = denial.errorCode
    ? { error: denial.message, code: denial.errorCode }
    : { error: denial.message }
  return NextResponse.json(body, { status: denial.status })
}

/** Map a denial onto a server-action `ActionFail`. */
export function toAccessAction(denial: AccessDenial): ActionFail {
  return fail(denial.code, denial.message)
}

/**
 * Shared mapper for the brittle `error.message === "Unauthorized"` /
 * `"Insufficient permissions"` try/catch ladders that were copy-pasted across
 * route handlers. Returns a response when the thrown error is a known auth
 * failure, or `null` so the caller can fall through to its own 500.
 *
 *   } catch (error) {
 *     const authResp = authErrorResponse(error)
 *     if (authResp) return authResp
 *     // ...existing 500
 *   }
 */
export function authErrorResponse(error: unknown): NextResponse | null {
  if (error instanceof Error) {
    if (error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    if (error.message === "Insufficient permissions") {
      return NextResponse.json(
        {
          error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED),
          code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED,
        },
        { status: 403 },
      )
    }
  }
  return null
}
