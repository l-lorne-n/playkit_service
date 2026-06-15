/**
 * Canonical permission catalog for PlayKit.
 *
 * This file is the **single source of truth** for "who can do what" across
 * dashboard server actions, API gateway, and SDK token enforcement. It is
 * intentionally a pure module — zero runtime dependencies, no Clerk, no DB —
 * so it can be imported from any runtime (server, edge, client) without
 * pulling auth glue or schema modules along.
 *
 * ## Model
 *
 * - **Scope** (`resource:action`): the atomic permission key that all gate
 *   sites check against. Example: `"game:delete"`, `"token:create"`.
 * - **Bundle** (`developer:full`, `player:play`): a named set of canonical
 *   scopes. Bundles are part of the public SDK contract — they let the SDK
 *   initialise with a coarse-grained scope string while still being checked
 *   against fine-grained atoms server-side.
 * - **Role → scope mapping** (`ROLE_SCOPES`): maps a UX-level role (Clerk
 *   `org:admin`, per-game `owner`/`editor`/`viewer`) to the set of scopes
 *   that role grants. This is the **only** place role semantics are encoded.
 *   Adding a new action = add the scope, decide which roles get it.
 *
 * ## Usage
 *
 * ```ts
 * import { hasScope, requireScope } from "@playkit/auth/scopes"
 *
 * // At a server-action gate site:
 * const denial = requireScope(
 *   { userId, orgRole, gameRole },
 *   "game:delete",
 *   { gameId },
 * )
 * if (denial) return denial  // -> { ok: false, code: "FORBIDDEN", ... }
 *
 * // For optimistic UI hiding:
 * if (!hasScope({ userId, orgRole, gameRole }, "game:transfer")) hideButton()
 *
 * // At the API gateway, after looking up the token row:
 * if (!hasScope({ userId: null, orgRole: null, tokenScopes: token.scopes }, "ai:call")) {
 *   return 403
 * }
 * ```
 *
 * ## Adding a new action
 *
 * 1. Add the scope string to `SCOPES`.
 * 2. Decide which roles should grant it; add it to the corresponding entries
 *    in `ROLE_SCOPES`.
 * 3. Use `requireScope(ctx, "your:scope")` at every enforcement site.
 *
 * That's it. No new helper functions, no new role checks.
 */

// ─────────────────────────────────────────────────────────────────────────────
// 1. Canonical scopes (resource:action)
// ─────────────────────────────────────────────────────────────────────────────

export const SCOPES = {
  // Game lifecycle (per-game)
  GAME_READ: "game:read",
  GAME_EDIT: "game:edit",           // name / description / configure / monetize
  GAME_DELETE: "game:delete",       // soft delete
  GAME_TRANSFER: "game:transfer",   // move between workspaces (admin-only)

  // Per-game collaborators
  MEMBERS_READ: "members:read",
  MEMBERS_MANAGE: "members:manage", // invite / role change / remove

  // Per-game API tokens
  TOKEN_READ: "token:read",
  TOKEN_CREATE: "token:create",
  TOKEN_REVOKE: "token:revoke",         // any token in scope
  TOKEN_REVOKE_OWN: "token:revoke_own", // only tokens the user created

  // Observability (per-game)
  LOGS_READ: "logs:read",
  SPEND_READ: "spend:read",
  ACTIVITY_READ: "activity:read",

  // Workspace-level
  WALLET_READ: "wallet:read",
  WALLET_MANAGE: "wallet:manage",
  ORG_MANAGE: "org:manage",

  // Runtime API
  AI_CALL: "ai:call",                       // SDK calls AI endpoints
  PLAYER_PROFILE_READ: "player:profile_read",
  USAGE_READ: "usage:read",                 // read aggregated cost/usage analytics
  IAP_READ: "iap:read",                     // read the IAP product catalog
  MICROBACKEND_INVOKE: "microbackend:invoke", // invoke the game's microbackend
} as const

export type Scope = (typeof SCOPES)[keyof typeof SCOPES]

const ALL_SCOPES: ReadonlySet<string> = new Set(Object.values(SCOPES))

export function isScope(s: string): s is Scope {
  return ALL_SCOPES.has(s)
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Bundle aliases — SDK public contract
// ─────────────────────────────────────────────────────────────────────────────
//
// `developer:full` and `player:play` are part of the public PlayKit SDK
// initialisation contract. They live here as bundles that expand to a set of
// canonical scopes. The SDK keeps writing the same string; this file decides
// what that string means.
//
// To grow `developer:full`'s power, add a scope to its array — every existing
// SDK and every existing token row inherits the new capability automatically.
// `game:transfer` / `wallet:manage` / `org:manage` are deliberately omitted:
// they are workspace-level and granted only via `org:admin`, never via tokens.

export const BUNDLES = {
  "developer:full": [
    SCOPES.GAME_READ,
    SCOPES.GAME_EDIT,
    SCOPES.GAME_DELETE,
    SCOPES.MEMBERS_READ,
    SCOPES.MEMBERS_MANAGE,
    SCOPES.TOKEN_READ,
    SCOPES.TOKEN_CREATE,
    SCOPES.TOKEN_REVOKE,
    SCOPES.LOGS_READ,
    SCOPES.SPEND_READ,
    SCOPES.ACTIVITY_READ,
    SCOPES.AI_CALL,
    SCOPES.USAGE_READ,
    SCOPES.IAP_READ,
    SCOPES.MICROBACKEND_INVOKE,
  ],
  "player:play": [SCOPES.AI_CALL, SCOPES.PLAYER_PROFILE_READ],
  // Read-only key safe to embed in an external analytics dashboard.
  "analytics:read": [SCOPES.USAGE_READ, SCOPES.IAP_READ, SCOPES.GAME_READ],
} as const satisfies Record<string, readonly Scope[]>

export type BundleAlias = keyof typeof BUNDLES

export function isBundleAlias(s: string): s is BundleAlias {
  return Object.prototype.hasOwnProperty.call(BUNDLES, s)
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Role → Scope mapping
// ─────────────────────────────────────────────────────────────────────────────
//
// The roles here are UX-level concepts. `admin` represents both Clerk
// `org:admin` and the sole owner of a personal workspace (which by convention
// has `orgRole === null`). The per-game roles match the `game_members.role`
// column.
//
// Edit this table to change "what owner can do" without touching any gate
// site. This is the entire policy surface.

export type GameRole = "owner" | "editor" | "viewer"

const ADMIN_SCOPES: readonly Scope[] = [
  ...BUNDLES["developer:full"],
  SCOPES.GAME_TRANSFER,
  SCOPES.WALLET_READ,
  SCOPES.WALLET_MANAGE,
  SCOPES.ORG_MANAGE,
]

const GAME_ROLE_SCOPES: Record<GameRole, readonly Scope[]> = {
  owner: [
    SCOPES.GAME_READ,
    SCOPES.GAME_EDIT,
    SCOPES.GAME_DELETE,
    SCOPES.MEMBERS_READ,
    SCOPES.MEMBERS_MANAGE,
    SCOPES.TOKEN_READ,
    SCOPES.TOKEN_CREATE,
    SCOPES.TOKEN_REVOKE,
    SCOPES.LOGS_READ,
    SCOPES.SPEND_READ,
    SCOPES.ACTIVITY_READ,
  ],
  editor: [
    SCOPES.GAME_READ,
    SCOPES.GAME_EDIT,
    SCOPES.MEMBERS_READ,
    SCOPES.TOKEN_READ,
    SCOPES.TOKEN_CREATE,
    SCOPES.TOKEN_REVOKE_OWN,
    SCOPES.LOGS_READ,
    SCOPES.SPEND_READ,
    SCOPES.ACTIVITY_READ,
  ],
  viewer: [
    SCOPES.GAME_READ,
    SCOPES.MEMBERS_READ,
    SCOPES.TOKEN_READ,
    SCOPES.LOGS_READ,
    SCOPES.SPEND_READ,
    SCOPES.ACTIVITY_READ,
  ],
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Resolve / check / require
// ─────────────────────────────────────────────────────────────────────────────

export type AuthContext = {
  /** Authenticated user id. May be null for unauthenticated/anonymous API calls. */
  userId: string | null
  /**
   * Clerk org role string. `"org:admin"` grants the admin scope set.
   * `null` is treated as personal workspace owner (also admin). Anything else
   * (e.g. `"org:member"`) carries no admin power on its own — they need a
   * `gameRole` or a `tokenScopes` entry to do anything.
   */
  orgRole: string | null
  /** Per-game role from `game_members.role` when checking a per-game scope. */
  gameRole?: GameRole | null
  /**
   * When a token (developer/player API key) is the caller, list its scopes
   * here (bundle aliases or canonical scopes — both work). Token-bearing calls
   * derive their scope set entirely from this field; role mappings are
   * ignored. Browser sessions leave this `undefined`.
   */
  tokenScopes?: readonly string[]
}

export type ResourceContext = {
  /** Game id when checking a per-game scope. */
  gameId?: string
  /**
   * For token revoke: the userId that originally created the token. Combined
   * with `token:revoke_own`, lets an editor revoke their own tokens but not
   * tokens minted by other people.
   */
  tokenCreatedBy?: string | null
}

const isOrgAdmin = (orgRole: string | null | undefined): boolean =>
  orgRole === "org:admin" || orgRole == null

export function expandBundle(s: string): readonly Scope[] {
  if (isBundleAlias(s)) return BUNDLES[s]
  if (isScope(s)) return [s]
  return []
}

/**
 * Expand the auth context to the flat set of scopes the caller currently has.
 *
 * Resolution priority:
 *   1. If `tokenScopes` is set, the caller is an API token. The scope set is
 *      just the union of expanded bundles + canonical scopes from that array.
 *      Role mappings are ignored — tokens carry their own authority.
 *   2. Otherwise the caller is a browser session: union of admin scopes (if
 *      org admin or personal workspace) and per-game role scopes (if a
 *      `gameRole` was passed).
 */
export function resolveScopes(ctx: AuthContext): Set<Scope> {
  const out = new Set<Scope>()

  if (ctx.tokenScopes !== undefined) {
    for (const s of ctx.tokenScopes) {
      for (const atom of expandBundle(s)) out.add(atom)
    }
    return out
  }

  if (isOrgAdmin(ctx.orgRole)) {
    for (const s of ADMIN_SCOPES) out.add(s)
  }
  if (ctx.gameRole) {
    for (const s of GAME_ROLE_SCOPES[ctx.gameRole]) out.add(s)
  }
  return out
}

export function hasScope(
  ctx: AuthContext,
  scope: Scope,
  resource?: ResourceContext,
): boolean {
  const set = resolveScopes(ctx)
  if (set.has(scope)) return true

  // The single resource-conditional rule in the model: if the caller has the
  // restricted `token:revoke_own` scope, it satisfies a `token:revoke` check
  // only when the resource's tokenCreatedBy matches the caller's userId.
  if (scope === SCOPES.TOKEN_REVOKE && set.has(SCOPES.TOKEN_REVOKE_OWN)) {
    if (!ctx.userId || !resource?.tokenCreatedBy) return false
    return resource.tokenCreatedBy === ctx.userId
  }
  return false
}

/**
 * Returns `null` when the scope is satisfied, or a structured denial object
 * when not. Callers in @playkit/console/server use the `requireScopeAction`
 * adapter to map the denial onto an `ActionResult<never>`. Callers in API
 * route handlers can branch on the return value directly.
 */
export type ScopeDenial = {
  ok: false
  code: "FORBIDDEN"
  scope: Scope
  message: string
}

export function requireScope(
  ctx: AuthContext,
  scope: Scope,
  resource?: ResourceContext,
): ScopeDenial | null {
  if (hasScope(ctx, scope, resource)) return null
  return {
    ok: false,
    code: "FORBIDDEN",
    scope,
    message: `Missing required scope: ${scope}`,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Token (API key) authorization — the gateway entry point
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Authorization check for an API token (developer/player key) at the gateway.
 *
 * Derives the token's scope set from its stored `scopes[]`. Legacy rows minted
 * before the scopes column may carry an empty array — fall back to the durable
 * id prefix (`dev-` → `developer:full`, otherwise `player:play`) so every
 * in-the-wild token keeps working with no backfill required. This is the single
 * place the gateway turns a token into a permission decision; it never reads
 * `token_type`. `token.scopes` rides on the cached token row, so this is
 * cache-local with no extra query.
 */
export function tokenAllows(
  token: { id: string; scopes?: readonly string[] | null },
  scope: Scope,
): boolean {
  const tokenScopes =
    token.scopes && token.scopes.length > 0
      ? token.scopes
      : [token.id.startsWith("dev-") ? "developer:full" : "player:play"]
  return hasScope({ userId: null, orgRole: null, tokenScopes }, scope)
}

/** Derive the legacy `tokenType` wire value from a token's scopes/prefix. */
export function tokenKind(token: {
  id: string
  scopes?: readonly string[] | null
}): "developer" | "player" {
  return tokenAllows(token, SCOPES.GAME_EDIT) ? "developer" : "player"
}

/**
 * Scopes safe to grant to a CLIENT-DISTRIBUTED key (one a creator hands to end
 * users or embeds in a public surface). Write / credential / mint / wallet /
 * org scopes must NEVER appear here. Enforce this server-side at the device-auth
 * / consent mint path (and on any SDK-requested scope set) — NOT on the
 * dashboard, where an owner may legitimately mint a full key for their own
 * backend / CI.
 */
export const CLIENT_DISTRIBUTABLE_SCOPES: ReadonlySet<Scope> = new Set([
  SCOPES.AI_CALL,
  SCOPES.PLAYER_PROFILE_READ,
  SCOPES.USAGE_READ,
  SCOPES.IAP_READ,
  SCOPES.GAME_READ,
  SCOPES.MICROBACKEND_INVOKE,
])

/**
 * `true` iff every requested scope (bundle alias or atom), once expanded to
 * canonical atoms, is in `CLIENT_DISTRIBUTABLE_SCOPES`.
 *
 * This is the mint-time guard for keys the SDK hands to end users (the
 * device-auth / consent player path). It deliberately exempts NOTHING — the
 * privileged `developer:full` bundle is not distributable, so the developer
 * branch must be gated by ownership (`canRequestDeveloperToken`) and skip this
 * check, never routed through it. Unknown scopes expand to `[]` and are
 * rejected (fail-closed), so a typo or a future write atom can't slip a
 * distributable key past the allowlist.
 */
export function scopesAreClientDistributable(requested: readonly string[]): boolean {
  for (const s of requested) {
    const atoms = expandBundle(s)
    if (atoms.length === 0) return false
    for (const atom of atoms) {
      if (!CLIENT_DISTRIBUTABLE_SCOPES.has(atom)) return false
    }
  }
  return true
}

/**
 * Parse an OAuth scope request into a validated, de-duped list.
 *
 * Accepts either an array of scope strings or a single space-delimited string
 * (RFC 6749 §3.3 form — also how device-auth persists a multi-scope grant in the
 * single `scope` text column). Each entry must be a known atom (`isScope`) or
 * bundle alias (`isBundleAlias`). Returns `null` if the request is empty or any
 * entry is unknown, so callers fail closed on a typo or an unsupported scope.
 */
export function parseScopeRequest(
  raw: string | readonly string[] | null | undefined,
): string[] | null {
  if (raw == null) return null
  const parts = (Array.isArray(raw) ? raw : String(raw).split(/\s+/))
    .map((s) => s.trim())
    .filter(Boolean)
  if (parts.length === 0) return null
  const seen = new Set<string>()
  for (const p of parts) {
    if (!isScope(p) && !isBundleAlias(p)) return null
    seen.add(p)
  }
  return [...seen]
}

/**
 * Serialise a parsed scope list back to the RFC 6749 space-delimited form used
 * by the `scope` wire field and the device-auth session column.
 */
export function formatScopeList(scopes: readonly string[]): string {
  return scopes.join(" ")
}

/**
 * `true` if the requested scope set needs an ownership gate — i.e. it is not
 * fully client-distributable. The device-auth mint path uses this to decide
 * whether to route through `canRequestDeveloperToken` (a developer-class key
 * with the `dev-` prefix) or mint a distributable player key. For the two legacy
 * bundles this matches the old binary exactly: `developer:full` → true,
 * `player:play` → false.
 */
export function scopeSetRequiresOwnership(scopes: readonly string[]): boolean {
  return !scopesAreClientDistributable(scopes)
}
