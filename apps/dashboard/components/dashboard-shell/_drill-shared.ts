/**
 * Shared NavLevel drill-down state machine for both
 * `dashboard-sidebar.tsx` (desktop) and `dashboard-mobile-nav.tsx` (mobile).
 *
 * Both surfaces use the same `top → <group-key>` slide model: top-level shows
 * group "cover" buttons; clicking one drills into that group's sub-level via
 * a horizontal Framer Motion slide. Sharing the keying + path-mapping here
 * prevents desktop and mobile from drifting apart when nav-data changes.
 */

import { DASHBOARD_NAV } from "./dashboard-nav-data"

export type GroupKey =
  | "models-text"
  | "models-image"
  | "models-stt"
  | "models-tts"
  | "models-3d"
  | "observe"
  | "configure"
  | "monetize"
  | "microbackend"
  | "account"

export type NavLevel = "top" | GroupKey

/**
 * Map sidebar group titleKey → NavLevel key. Each model capability is its own
 * top-level drill group (so the user lands on a per-capability sub-level
 * containing `Models list` + `Playground` leaves, instead of bouncing into
 * a route that has its own internal tabs).
 */
export const GROUP_KEY_BY_TITLE: Record<string, GroupKey> = {
  "sidebar.models.text": "models-text",
  "sidebar.models.image": "models-image",
  "sidebar.models.stt": "models-stt",
  "sidebar.models.tts": "models-tts",
  "sidebar.models.threeD": "models-3d",
  "sidebar.group.observe": "observe",
  "sidebar.group.configure": "configure",
  "sidebar.group.monetize": "monetize",
  "sidebar.group.microbackend": "microbackend",
  "sidebar.group.account": "account",
}

/** GroupKey → true when this is one of the model-capability groups. */
export function isModelsGroup(key: GroupKey): boolean {
  return (
    key === "models-text" ||
    key === "models-image" ||
    key === "models-stt" ||
    key === "models-tts" ||
    key === "models-3d"
  )
}

/**
 * Resolve a URL pathname to the NavLevel that contains it, so opening the
 * sidebar / mobile-nav restores you to the right sub-level instead of
 * always starting from "top". Falls back to "top" for paths outside any
 * drill group (e.g. /, /games/<id>/members). Query-string is ignored —
 * nav-data items may carry `?tab=...` but routing happens by pathname.
 *
 * Account-level paths (Tokens / SDK / Wallet / Org / Settings) always
 * resolve to "top": the account zone is rendered flat on both sidebar and
 * mobile-nav, so there is no "account" sub-level to land in.
 */
export function pathnameToGroup(pathname: string): NavLevel {
  for (const group of DASHBOARD_NAV) {
    if (!group.titleKey) continue
    const key = GROUP_KEY_BY_TITLE[group.titleKey]
    if (!key) continue
    if (key === "account") continue
    for (const item of group.items) {
      const itemPath = item.href.split("?")[0]
      const hit =
        itemPath === "/" ? pathname === "/" : pathname.startsWith(itemPath)
      if (hit) return key
    }
  }
  return "top"
}

/**
 * Path-only active matcher. Returns true when the current pathname matches
 * the given href's path component (query is ignored). Use this for leaves
 * whose URLs do not carry query params.
 */
export function isLeafActive(pathname: string, href: string): boolean {
  const path = href.split("?")[0]
  if (path === "/") return pathname === "/"
  return pathname === path || pathname.startsWith(`${path}/`)
}

/**
 * Query-aware active matcher for the model-capability sub-leaves, where
 * `?tab=models|playground` distinguishes the two leaves under the same
 * pathname. Default-tab semantics: when `tab` is absent from the URL we
 * treat it as `models`, so the "Models list" leaf is active on a bare
 * `/models/text` visit.
 */
export function isLeafActiveWithQuery(
  pathname: string,
  searchParams: URLSearchParams | null,
  href: string,
): boolean {
  const [path, query] = href.split("?")
  const pathMatches =
    path === "/"
      ? pathname === "/"
      : pathname === path || pathname.startsWith(`${path}/`)
  if (!pathMatches) return false
  if (!query) return true

  const want = new URLSearchParams(query)
  for (const [key, expected] of want) {
    const actual = searchParams?.get(key) ?? null
    if (key === "tab" && actual === null && expected === "models") continue
    if (actual !== expected) return false
  }
  return true
}

/**
 * Bi-directional horizontal slide. `direction > 0` = entering sub-level
 * (right→left). `direction < 0` = going back (left→right). The same value
 * drives exit so two motion children behave like a single timeline.
 */
export const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? "100%" : "-100%",
    opacity: 0,
  }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({
    x: direction > 0 ? "-100%" : "100%",
    opacity: 0,
  }),
}
