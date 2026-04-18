export type CurrencyBundle = {
  ownerId: string
  buildId: string
  buildName: string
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
  | { kind: "no-build"; builds: [] }
  | {
      kind: "loaded"
      bundle: CurrencyBundle
      builds: { id: string; name: string; channelType: string | null }[]
    }
