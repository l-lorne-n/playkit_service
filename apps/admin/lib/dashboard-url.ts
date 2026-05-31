/**
 * The developer dashboard is a separate Next app deployed at its own origin, so
 * a root-relative `/dashboard` link from the admin (captain) app would resolve
 * against the admin origin and 404. Cross-app navigation must use the dashboard's
 * absolute origin.
 *
 * Mirrors the localhost fallback used elsewhere. NEXT_PUBLIC_* is inlined at
 * build time, so changing the env requires a redeploy.
 */
const DASHBOARD_URL = process.env.NEXT_PUBLIC_DASHBOARD_URL || 'http://localhost:15601'

/** Absolute URL into the developer dashboard app. `dashboardUrl()` → its overview. */
export function dashboardUrl(path = ''): string {
  if (!path) return DASHBOARD_URL
  return `${DASHBOARD_URL}${path.startsWith('/') ? path : `/${path}`}`
}
