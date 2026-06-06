export type GiftCodeRow = {
  id: string
  code: string
  credits: number
  maxUses: number
  currentUses: number
  expiresAt: string | null
  isActive: boolean
  createdAt: string
  createdBy: string
}

export type GiftCodeRedemptionRow = {
  id: string
  userId: string
  creditsReceived: number
  redeemedAt: string | null
}

export type GiftType = "balance" | "credits" | "features"

export type GiftClaimCondition = {
  min_account_age?: number
  valid_from?: string
  valid_until?: string
  targeted_user_id?: string
  maximum_claims?: number
}

export type DeveloperGiftTypeRow = {
  id: string
  name: string
  displayName: string
  description: string | null
  giftType: GiftType
  amount: number
  autoClaim: boolean
  isActive: boolean
  claimCondition: GiftClaimCondition
  createdAt: string
  updatedAt: string
}

export type DeveloperGiftClaimRow = {
  id: string
  userId: string
  giftTypeId: string
  giftTypeName: string
  giftTypeDisplayName: string
  giftTypeKind: GiftType
  amountClaimed: number
  status: "claimed" | "processed" | "failed"
  claimedAt: string
  processedAt: string | null
}

export type PromotionType =
  | "first_recharge"
  | "cumulative"
  | "time_limited"
  | "special"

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
  updatedAt: string
}

export type PromotionClaimRow = {
  id: string
  promotionId: string
  userId: string
  originalAmount: number
  discountAmount: number
  finalAmount: number
  claimedAt: string
  promotionDisplayName: string
  promotionType: string
}

export type ActivityBundle = {
  giftCodes: {
    rows: GiftCodeRow[]
  }
  developerGifts: {
    types: DeveloperGiftTypeRow[]
    claims: DeveloperGiftClaimRow[]
  }
  rechargePromotions: {
    promotions: RechargePromotionRow[]
    claims: PromotionClaimRow[]
  }
}
