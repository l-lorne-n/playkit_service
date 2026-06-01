/**
 * The player app is deployed at its own origin (separate Next app, like the
 * dashboard). Navigation from the homepage to a player route must use the
 * player's absolute origin, not a root-relative path. Mirrors `dashboard-url.ts`.
 *
 * Mirrors the localhost fallback used for local dev (player runs on :15604).
 * NEXT_PUBLIC_* is inlined at build time, so changing the env requires a redeploy.
 */
const PLAYER_URL = process.env.NEXT_PUBLIC_PLAYER_URL || 'http://localhost:15604'

/** Absolute URL into the player app. `playerUrl()` → the player home. */
export function playerUrl(path = ''): string {
  if (!path) return PLAYER_URL
  return `${PLAYER_URL}${path.startsWith('/') ? path : `/${path}`}`
}
