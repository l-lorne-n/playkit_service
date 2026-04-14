import "server-only"
import {
  db,
  developer_gift_claims,
  developer_gift_types,
  getGiftCodes,
  recharge_promotion_claims,
  recharge_promotions,
  type GiftCode,
} from "@playkit/db"
import { desc, eq } from "@playkit/db/orm"
import type {
  ActivityBundle,
  DeveloperGiftClaimRow,
  DeveloperGiftTypeRow,
  GiftClaimCondition,
  GiftCodeRow,
  GiftType,
  PromotionClaimRow,
  PromotionType,
  RechargePromotionRow,
} from "./_types"

function toGiftCodeRow(g: GiftCode): GiftCodeRow {
  return {
    id: g.id,
    code: g.code,
    credits: Number(g.credits ?? 0),
    maxUses: Number(g.max_uses ?? 0),
    currentUses: Number(g.current_uses ?? 0),
    expiresAt: g.expires_at ?? null,
    isActive: Boolean(g.is_active),
    createdAt: g.created_at ?? "",
    createdBy: g.created_by,
  }
}

async function loadGiftCodes(): Promise<GiftCodeRow[]> {
  const rows = await getGiftCodes()
  return rows.map(toGiftCodeRow)
}

async function loadDeveloperGiftTypes(): Promise<DeveloperGiftTypeRow[]> {
  const rows = await db
    .select()
    .from(developer_gift_types)
    .orderBy(desc(developer_gift_types.created_at))

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    displayName: r.display_name,
    description: r.description ?? null,
    giftType: r.gift_type as GiftType,
    amount: Number(r.amount ?? 0),
    autoClaim: Boolean(r.auto_claim),
    isActive: Boolean(r.is_active),
    claimCondition: (r.claim_condition ?? {}) as GiftClaimCondition,
    createdAt: r.created_at ?? "",
    updatedAt: r.updated_at ?? "",
  }))
}

async function loadDeveloperGiftClaims(
  limit = 200,
): Promise<DeveloperGiftClaimRow[]> {
  const rows = await db
    .select({
      id: developer_gift_claims.id,
      user_id: developer_gift_claims.user_id,
      gift_type_id: developer_gift_claims.gift_type_id,
      amount_claimed: developer_gift_claims.amount_claimed,
      status: developer_gift_claims.status,
      claimed_at: developer_gift_claims.claimed_at,
      processed_at: developer_gift_claims.processed_at,
      gt_name: developer_gift_types.name,
      gt_display_name: developer_gift_types.display_name,
      gt_kind: developer_gift_types.gift_type,
    })
    .from(developer_gift_claims)
    .innerJoin(
      developer_gift_types,
      eq(developer_gift_claims.gift_type_id, developer_gift_types.id),
    )
    .orderBy(desc(developer_gift_claims.claimed_at))
    .limit(limit)

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    giftTypeId: r.gift_type_id,
    giftTypeName: r.gt_name ?? "",
    giftTypeDisplayName: r.gt_display_name ?? "",
    giftTypeKind: (r.gt_kind ?? "balance") as GiftType,
    amountClaimed: Number(r.amount_claimed ?? 0),
    status: (r.status ?? "claimed") as DeveloperGiftClaimRow["status"],
    claimedAt: r.claimed_at ?? "",
    processedAt: r.processed_at ?? null,
  }))
}

async function loadRechargePromotions(): Promise<RechargePromotionRow[]> {
  const rows = await db
    .select()
    .from(recharge_promotions)
    .orderBy(desc(recharge_promotions.created_at))

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    displayName: r.display_name,
    description: r.description ?? null,
    promotionType: r.promotion_type as PromotionType,
    discountRate: r.discount_rate != null ? Number(r.discount_rate) : null,
    discountAmount:
      r.discount_amount != null ? Number(r.discount_amount) : null,
    maxDiscount: r.max_discount != null ? Number(r.max_discount) : null,
    minAmount: r.min_amount != null ? Number(r.min_amount) : null,
    isActive: Boolean(r.is_active),
    validFrom: r.valid_from ?? null,
    validUntil: r.valid_until ?? null,
    createdAt: r.created_at ?? "",
    updatedAt: r.updated_at ?? "",
  }))
}

async function loadPromotionClaims(limit = 500): Promise<PromotionClaimRow[]> {
  const rows = await db
    .select({
      id: recharge_promotion_claims.id,
      promotion_id: recharge_promotion_claims.promotion_id,
      user_id: recharge_promotion_claims.user_id,
      original_amount: recharge_promotion_claims.original_amount,
      discount_amount: recharge_promotion_claims.discount_amount,
      final_amount: recharge_promotion_claims.final_amount,
      claimed_at: recharge_promotion_claims.claimed_at,
      rp_display: recharge_promotions.display_name,
      rp_type: recharge_promotions.promotion_type,
    })
    .from(recharge_promotion_claims)
    .innerJoin(
      recharge_promotions,
      eq(recharge_promotion_claims.promotion_id, recharge_promotions.id),
    )
    .orderBy(desc(recharge_promotion_claims.claimed_at))
    .limit(limit)

  return rows.map((r) => ({
    id: r.id,
    promotionId: r.promotion_id,
    userId: r.user_id,
    originalAmount: Number(r.original_amount ?? 0),
    discountAmount: Number(r.discount_amount ?? 0),
    finalAmount: Number(r.final_amount ?? 0),
    claimedAt: r.claimed_at ?? "",
    promotionDisplayName: r.rp_display ?? "",
    promotionType: r.rp_type ?? "",
  }))
}

export async function loadActivityBundle(): Promise<ActivityBundle> {
  const [giftCodes, devGiftTypes, devGiftClaims, promotions, promotionClaims] =
    await Promise.all([
      loadGiftCodes(),
      loadDeveloperGiftTypes(),
      loadDeveloperGiftClaims(),
      loadRechargePromotions(),
      loadPromotionClaims(),
    ])

  return {
    giftCodes: { rows: giftCodes },
    developerGifts: { types: devGiftTypes, claims: devGiftClaims },
    rechargePromotions: { promotions, claims: promotionClaims },
  }
}

