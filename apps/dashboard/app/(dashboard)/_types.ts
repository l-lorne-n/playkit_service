import type { AvailableGift } from "./wallet/_types"

export type OverviewBundle = {
  channelId: string
  channelName: string
  channelType: string | null
  billingTo: "player" | "developer"
  createdAt: string
  // 可领取的开发者礼包（用户级，与频道无关）
  availableGifts: AvailableGift[]
  // KPI
  requests24h: number
  errors24h: number
  activeUsers24h: number
  mau: number
  costUsd30d: number
  // 趋势图数据 (7d daily)
  requestsTrend: { date: string; requests: number }[]
  spendTrend: { date: string; costUsd: number }[]
  // Top 模型
  topModels: { modelName: string; requests: number; costUsd: number }[]
  // 最近日志
  recentLogs: {
    id: string
    modelName: string
    createdAt: string
    costUsd: number
  }[]
  // channels for picker
  channels: { id: string; name: string; channelType: string | null }[]
}

export type OverviewView =
  | { kind: "no-channel" }
  | { kind: "loaded"; bundle: OverviewBundle }
