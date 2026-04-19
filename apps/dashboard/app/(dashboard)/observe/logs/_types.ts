/**
 * Observe · Logs — shared types.
 *
 * Safe to import from both client and server code (no server-only imports).
 */

export type LogFilters = {
  /** Channel (game) id scope. Empty when the owner has no channel selected. */
  channelId: string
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
  channelId: string | null
  action: string
  details: unknown
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
  billedTo: string | null
  billingMode: string | null
}

export type ChannelChoice = {
  id: string
  name: string
}

export type LogsResult = {
  /** Current channel scope (null when the owner has no channels). */
  channelId: string | null
  channels: ChannelChoice[]
  rows: LogRow[]
  total: number
  page: number
  pageSize: number
  filters: LogFilters
}
