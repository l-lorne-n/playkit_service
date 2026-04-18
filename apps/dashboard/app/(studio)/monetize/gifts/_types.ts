export type GiftCodeRow = {
  id: string
  code: string
  creditsUsd: number
  maxUses: number
  currentUses: number
  createdBy: string
  expiresAt: string | null
  isActive: boolean
  createdAt: string
}

export type DeveloperGiftClaimRow = {
  id: string
  giftTypeId: string
  giftName: string
  giftDisplayName: string
  giftKind: "balance" | "credits" | "features"
  amountClaimed: number
  status: "claimed" | "processed" | "failed"
  claimedAt: string
  processedAt: string | null
}

export type PromotionType = "first_recharge" | "cumulative" | "time_limited" | "special"

export type RechargePromotionRow = {
  id: string
  name: string
  displayName: string
  description: string | null
  promotionType: PromotionType
  discountRate: number | null
  discountAmount: number | null
  maxDiscount: number | null
  minAmount: number | null
  isActive: boolean
  validFrom: string | null
  validUntil: string | null
  createdAt: string
}

export type GiftsBundle = {
  ownerId: string
  channelId: string
  channelName: string
  channelType: string
  isStandalone: boolean
  isModifiable: boolean
  canManageCodes: boolean
  canManagePromotions: boolean
  giftCodes: GiftCodeRow[]
  developerGifts: DeveloperGiftClaimRow[]
  promotions: RechargePromotionRow[]
}

export type GiftsView =
  | { kind: "no-channel"; channels: [] }
  | {
      kind: "loaded"
      bundle: GiftsBundle
      channels: { id: string; name: string; channelType: string | null }[]
    }
