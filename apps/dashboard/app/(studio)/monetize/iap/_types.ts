export type IapRow = {
  id: string
  sku: string
  name: string
  description: string | null
  priceUsd: number
  rechargeRate: number
  creditsAmount: number
  displayAmount: number
  platformProductId: string | null
  isActive: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export type IapBundle = {
  ownerId: string
  channelId: string
  channelName: string
  channelType: string
  isStandalone: boolean
  isModifiable: boolean
  billingMode: "on_demand" | "iap" | "free"
  billingTo: "player" | "developer"
  products: IapRow[]
}

export type IapView =
  | { kind: "no-channel"; channels: [] }
  | {
      kind: "loaded"
      bundle: IapBundle
      channels: { id: string; name: string; channelType: string | null }[]
    }
