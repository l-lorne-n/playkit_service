export type CurrencyBundle = {
  ownerId: string
  channelId: string
  channelName: string
  channelType: string
  isStandalone: boolean
  isModifiable: boolean
  billingMode: "on_demand" | "iap" | "free"
  usdToDisplayRate: number
  welcomeBonusEnabled: boolean
  welcomeBonusUsd: number
  dailyBonusEnabled: boolean
  dailyBonusUsd: number
}

export type CurrencyView =
  | { kind: "no-channel"; channels: [] }
  | {
      kind: "loaded"
      bundle: CurrencyBundle
      channels: { id: string; name: string; channelType: string | null }[]
    }
