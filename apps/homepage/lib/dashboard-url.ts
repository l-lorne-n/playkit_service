/**
 * The dashboard app is deployed at its own origin (the homepage and dashboard
 * are now separate Next apps). Page navigation from the homepage to a dashboard
 * route must therefore use the dashboard's absolute origin, not a root-relative
 * path — a relative `/dashboard` would resolve against the homepage origin and
 * 404. (API/fetch calls are a separate concern and stay same-origin via the
 * rewrites in next.config.mjs so Clerk's `__session` cookie is carried.)
 *
 * Mirrors the localhost fallback used in next.config.mjs so local dev works.
 * NEXT_PUBLIC_* is inlined at build time, so changing the env requires a redeploy.
 */
const DASHBOARD_URL = process.env.NEXT_PUBLIC_DASHBOARD_URL || 'http://localhost:15601'

/** Absolute URL into the dashboard app. `dashboardUrl()` → the console overview. */
export function dashboardUrl(path = ''): string {
  if (!path) return DASHBOARD_URL
  return `${DASHBOARD_URL}${path.startsWith('/') ? path : `/${path}`}`
}
