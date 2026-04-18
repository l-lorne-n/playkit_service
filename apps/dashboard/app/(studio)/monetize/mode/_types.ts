export type BillingTo = "player" | "developer"
export type BillingMode = "on_demand" | "iap" | "free"

export type BillingModeBundle = {
  ownerId: string
  buildId: string
  buildName: string
  channelType: string
  isStandalone: boolean
  isModifiable: boolean
  billingTo: BillingTo
  billingMode: BillingMode
}

export type BillingModeView =
  | { kind: "no-build"; builds: [] }
  | { kind: "loaded"; bundle: BillingModeBundle; builds: BuildListItem[] }

export type BuildListItem = {
  id: string
  name: string
  channelType: string | null
}
