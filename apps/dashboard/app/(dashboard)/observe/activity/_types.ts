/**
 * Observe · Activity — shared types.
 *
 * Safe to import from both client and server code (no server-only imports).
 */

export type ActivityRange = "1h" | "24h" | "7d" | "30d"

export type ActivityPoint = {
  /** ISO timestamp of the bucket start. */
  timestamp: string
  /** Count of AI model requests inside the bucket. */
  requests: number
  /** Error count (failover_events with success=false) inside the bucket. */
  errors: number
}

export type TopPlayer = {
  userId: string
  requests: number
  costUsd: number
}

export type TopModel = {
  modelName: string
  requests: number
  costUsd: number
}

export type TopEndpoint = {
  action: string
  requests: number
}

export type ActivityTotals = {
  /** Distinct active users seen in the current range. */
  activeUsers: number
  /** Distinct monthly active users (30d rolling, regardless of the selected range). */
  monthlyActiveUsers: number
  /** Total AI request count in the current range. */
  requests: number
  /** Total error count in the current range. */
  errors: number
}

export type ActivityBundle = {
  channelId: string
  channelName: string
  range: ActivityRange
  series: ActivityPoint[]
  /** DAU-style series: one point per day, count of distinct users. */
  dauSeries: { date: string; users: number }[]
  topPlayers: TopPlayer[]
  topModels: TopModel[]
  topEndpoints: TopEndpoint[]
  totals: ActivityTotals
}

export type ActivityView =
  | { kind: "no-channel"; channels: [] }
  | {
      kind: "loaded"
      bundle: ActivityBundle
      channels: { id: string; name: string; channelType: string | null }[]
    }
