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
  buildId: string
  buildName: string
  channelType: string
  isStandalone: boolean
  isModifiable: boolean
  billingMode: "on_demand" | "iap" | "free"
  billingTo: "player" | "developer"
  products: IapRow[]
}

export type IapView =
  | { kind: "no-build"; builds: [] }
  | {
      kind: "loaded"
      bundle: IapBundle
      builds: { id: string; name: string; channelType: string | null }[]
    }
