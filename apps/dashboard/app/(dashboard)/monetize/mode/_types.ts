export type BillingTo = "player" | "developer"
export type BillingMode = "on_demand" | "iap" | "free"

export type BillingModeBundle = {
  ownerId: string
  channelId: string
  channelName: string
  channelType: string
  isStandalone: boolean
  isModifiable: boolean
  billingTo: BillingTo
  billingMode: BillingMode
  blockPlayerAiAccess: boolean
}

export type BillingModeView =
  | { kind: "no-channel"; channels: [] }
  | { kind: "loaded"; bundle: BillingModeBundle; channels: ChannelListItem[] }

export type ChannelListItem = {
  id: string
  name: string
  channelType: string | null
}
