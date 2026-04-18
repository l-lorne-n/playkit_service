/**
 * Observe · Logs — shared types.
 *
 * Safe to import from both client and server code (no server-only imports).
 */

export type LogFilters = {
  /** Build (game) id scope. Empty when the owner has no build selected. */
  buildId: string
  /** Caller display name (billed-to-style free-form). */
  userId: string
  /** Log action filter, e.g. `ai_completion`, `ai_error`. */
  action: string
  /** Free-text search over action / ids / details. */
  search: string
}

export type LogRow = {
  id: string
  userId: string
  buildId: string | null
  action: string
  details: unknown
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
  billedTo: string | null
  billingMode: string | null
}

export type BuildChoice = {
  id: string
  name: string
}

export type LogsResult = {
  /** Current build scope (null when the owner has no builds). */
  buildId: string | null
  builds: BuildChoice[]
  rows: LogRow[]
  total: number
  page: number
  pageSize: number
  filters: LogFilters
}
