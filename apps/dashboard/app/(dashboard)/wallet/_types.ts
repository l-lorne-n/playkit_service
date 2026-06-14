export type WalletSummary = {
  balanceUsd: number
  maxOverdraftUsd: number
  totalRechargedUsd: number
  totalConsumedUsd: number
  isActive: boolean
}

export type AvailableGift = {
  id: string
  name: string
  displayName: string
  kind: "balance" | "credits" | "features"
  amount: number
  description: string | null
}

export type RechargeRow = {
  id: string
  amountUsd: number
  paymentMethod: string
  description: string | null
  createdAt: string
}

export type ConsumptionRow = {
  id: string
  amountUsd: number
  modelName: string | null
  gameId: string | null
  description: string | null
  createdAt: string
}

export type WalletSpendByModel = {
  modelName: string
  requests: number
  costUsd: number
}

export type WalletBundle = {
  ownerId: string
  userId: string
  isOrganization: boolean
  summary: WalletSummary
  availableGifts: AvailableGift[]
  recharges: RechargeRow[]
  consumptions: ConsumptionRow[]
  /** 近 7 天日均消费，用来算"剩余天数"。 */
  dailyAvgUsd: number
  /** 基于余额和 dailyAvg 估的剩余天数；<=0 或无消费时为 null。 */
  estimatedDaysLeft: number | null
  /** 近 30 天总消费（USD）。 */
  spend30dUsd: number
  /** 近 30 天按模型聚合的消费明细。 */
  spendByModel: WalletSpendByModel[]
}
