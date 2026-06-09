/**
 * Dashboard scope helpers — shared between server and client.
 *
 * The dashboard shell carries a two-level scope in the URL:
 *
 *   ?title=<titleId>&channel=<gameId>
 *
 * These keys are stable and used everywhere (ai page, configure pages, etc.).
 * The helpers below are pure, have no framework deps, and are safe to import
 * from server components, client components, and route handlers alike.
 */

export const SCOPE_PROJECT_KEY = "title"
export const SCOPE_BUILD_KEY = "channel"

/**
 * Account/global routes that are NOT scoped to a title/channel and must never
 * carry `?title=&channel=`. These operate at the owner/org level: wallet/org/
 * settings live in the avatar menu, tokens/SDK in the sidebar's account zone —
 * none of them read scope.
 *
 * This list is the SINGLE SOURCE OF TRUTH. Do NOT re-derive it from
 * `DASHBOARD_NAV`'s account group — that group only lists tokens/SDK
 * (wallet/org/settings were moved to the avatar menu) and would under-cover.
 *
 * Intentionally excludes path-scoped detail pages (`/title/…`, `/games/…`):
 * they carry their identifiers in the path so a query scope is merely
 * redundant there, and listing them would change what the header game-switcher
 * does on those pages (it would navigate away on pick). Out of scope for the
 * "account pages shouldn't self-redirect" fix this list backs.
 */
export const SCOPE_FREE_ROUTE_PREFIXES = [
  "/wallet",
  "/tokens",
  "/sdk",
  "/settings",
  "/org",
] as const

/**
 * True when `pathname` is a scope-free route (see
 * {@link SCOPE_FREE_ROUTE_PREFIXES}). Matches the prefix exactly or at a path
 * segment boundary, so `/settings` and `/settings/x` match but a hypothetical
 * `/settings-export` would not.
 */
export function isScopeFreeRoute(pathname: string): boolean {
  return SCOPE_FREE_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}

/** Fully-resolved scope carried through the dashboard shell. */
export type DashboardScope = {
  /** `titles.id`. Backed by the `title` schema; surfaced as "Title" in UI. */
  titleId: string
  /** `games.id`. May be null when the title has no channels yet. */
  channelId: string | null
}

/**
 * Source type for {@link parseScope}. Accepts either a web `URLSearchParams`
 * (what the Next.js `useSearchParams()` hook returns) or a plain record — the
 * shape server components receive via the `searchParams` page prop.
 */
export type ScopeSource =
  | URLSearchParams
  | ReadonlyURLSearchParamsLike
  | Record<string, string | string[] | undefined>

/** Minimal `URLSearchParams` surface. Matches Next's ReadonlyURLSearchParams. */
export interface ReadonlyURLSearchParamsLike {
  get(name: string): string | null
}

function readKey(source: ScopeSource, key: string): string | undefined {
  if (typeof (source as ReadonlyURLSearchParamsLike).get === "function") {
    const raw = (source as ReadonlyURLSearchParamsLike).get(key)
    return raw === null ? undefined : raw
  }
  const record = source as Record<string, string | string[] | undefined>
  const raw = record[key]
  if (Array.isArray(raw)) return raw[0]
  return raw
}

/**
 * Extract the scope from a URLSearchParams or a searchParams record.
 *
 * Returns `Partial<DashboardScope>` because the URL may carry either, both, or
 * neither key. Empty strings are treated as absent.
 */
export function parseScope(source: ScopeSource): Partial<DashboardScope> {
  const titleId = readKey(source, SCOPE_PROJECT_KEY)?.trim()
  const channelId = readKey(source, SCOPE_BUILD_KEY)?.trim()
  const out: Partial<DashboardScope> = {}
  if (titleId) out.titleId = titleId
  if (channelId) out.channelId = channelId
  return out
}

/**
 * Build a URL (path + query string) that carries the given scope.
 *
 * - Unset scope keys are omitted from the query entirely (so legacy links like
 *   `/sdk` stay clean when they don't need scope).
 * - `extra` entries are layered on top of scope keys; they can override or add.
 * - `pathname` is returned verbatim, no trailing slash mutation.
 */
export function buildScopeUrl(
  pathname: string,
  scope: Partial<DashboardScope>,
  extra?: Record<string, string | null | undefined>,
): string {
  const [path, existingQuery = ""] = pathname.split("?")
  const params = new URLSearchParams(existingQuery)
  if (scope.titleId) params.set(SCOPE_PROJECT_KEY, scope.titleId)
  if (scope.channelId) params.set(SCOPE_BUILD_KEY, scope.channelId)
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (value === null || value === undefined || value === "") {
        params.delete(key)
      } else {
        params.set(key, value)
      }
    }
  }
  const qs = params.toString()
  return qs ? `${path}?${qs}` : path
}

/**
 * Merge a fetched titles-with-channels list with a (potentially stale) scope
 * from the URL, producing the scope that should actually render.
 *
 * Rules:
 *   1. If requested titleId exists → keep it. Otherwise fall back to the
 *      first title in the list.
 *   2. If requested channelId exists under the resolved title → keep it.
 *      Otherwise fall back to the title's first channel, or null.
 *
 * Returns `null` when the owner has no titles at all.
 */
export function resolveScope(
  titles: ReadonlyArray<{
    id: string
    channels: ReadonlyArray<{ id: string }>
  }>,
  requested: Partial<DashboardScope>,
): DashboardScope | null {
  if (titles.length === 0) return null

  const requestedTitle = requested.titleId
    ? titles.find((p) => p.id === requested.titleId)
    : undefined
  const title = requestedTitle ?? titles[0]

  const requestedChannel = requested.channelId
    ? title.channels.find((b) => b.id === requested.channelId)
    : undefined
  const channel =
    requestedChannel ?? (title.channels.length > 0 ? title.channels[0] : null)

  return {
    titleId: title.id,
    channelId: channel ? channel.id : null,
  }
}
