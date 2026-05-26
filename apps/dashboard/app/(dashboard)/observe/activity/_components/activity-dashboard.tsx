/**
 * ActivityDashboard — public re-export of the activity client component.
 *
 * The actual implementation lives in `activity-page-client.tsx` (the original
 * file pattern used across this app). This module exists so the page can
 * import the dashboard under its product name (`ActivityDashboard`) when we
 * later want to swap implementations or compose multiple sub-dashboards.
 */

export { ActivityPageClient as ActivityDashboard } from "./activity-page-client"
