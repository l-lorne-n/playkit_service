/**
 * SpendDashboard — public re-export of the spend client component.
 *
 * The actual implementation lives in `spend-page-client.tsx` (the original
 * file pattern used across this app). This module exists so the page can
 * import the dashboard under its product name (`SpendDashboard`) when we
 * later want to swap implementations or compose multiple sub-dashboards.
 */

export { SpendPageClient as SpendDashboard } from "./spend-page-client"
