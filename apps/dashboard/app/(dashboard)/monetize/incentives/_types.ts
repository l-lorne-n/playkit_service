export type IncentivesBundle = {
  channelId: string
  channelName: string
  isModifiable: boolean
  billingMode: "on_demand" | "iap" | "free"
  usdToDisplayRate: number
  welcomeBonusEnabled: boolean
  welcomeBonusUsd: number
  dailyBonusEnabled: boolean
  dailyBonusUsd: number
}

export type IncentivesView =
  | { kind: "no-channel"; channels: [] }
  | {
      kind: "loaded"
      bundle: IncentivesBundle
      channels: { id: string; name: string; channelType: string | null }[]
    }
