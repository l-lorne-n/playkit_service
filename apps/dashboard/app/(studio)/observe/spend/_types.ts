/**
 * Observe · Spend — shared types.
 *
 * Safe to import from both client and server code (no server-only imports).
 */

export type SpendRange = "24h" | "7d" | "30d" | "90d"

export type SpendByModelRow = {
  modelName: string
  provider: string
  requests: number
  tokens: number
  costUsd: number
}

export type SpendByProviderRow = {
  provider: string
  requests: number
  costUsd: number
}

export type SpendDailyPoint = {
  date: string
  costUsd: number
  requests: number
}

export type SpendTotals = {
  totalCostUsd: number
  totalRequests: number
  totalTokens: number
  /** Equivalent CNY at the default display rate. */
  totalCostCny: number
}

export type SpendBundle = {
  channelId: string
  channelName: string
  range: SpendRange
  totals: SpendTotals
  byModel: SpendByModelRow[]
  byProvider: SpendByProviderRow[]
  daily: SpendDailyPoint[]
}

export type SpendView =
  | { kind: "no-channel"; channels: [] }
  | {
      kind: "loaded"
      bundle: SpendBundle
      channels: { id: string; name: string; channelType: string | null }[]
    }
