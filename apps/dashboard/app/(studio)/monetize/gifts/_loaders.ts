import "server-only"

import {
  db,
  developer_gift_claims,
  developer_gift_types,
  getGiftCodes,
  recharge_promotions,
  type GiftCode,
} from "@playkit/db"
import { desc, eq } from "@playkit/db/orm"
import { auth } from "@clerk/nextjs/server"
import { getLocalizedText } from "@/lib/i18n-utils"
import { resolveChannelScope } from "../_lib/resolve-channel"
import type {
  DeveloperGiftClaimRow,
  GiftCodeRow,
  GiftsView,
  PromotionType,
  RechargePromotionRow,
} from "./_types"

function toGiftCodeRow(c: GiftCode): GiftCodeRow {
  return {
    id: c.id,
    code: c.code,
    creditsUsd: Number(c.credits ?? 0),
    maxUses: Number(c.max_uses ?? 0),
    currentUses: Number(c.current_uses ?? 0),
    createdBy: c.created_by,
    expiresAt: c.expires_at,
    isActive: c.is_active ?? false,
    createdAt: c.created_at ?? new Date().toISOString(),
  }
}

function isPromotionType(v: unknown): v is PromotionType {
  return (
    v === "first_recharge" ||
    v === "cumulative" ||
    v === "time_limited" ||
    v === "special"
  )
}

async function loadDeveloperGiftClaims(
  userId: string,
): Promise<DeveloperGiftClaimRow[]> {
  try {
    const rows = await db
      .select({
        claim: developer_gift_claims,
        gift: developer_gift_types,
      })
      .from(developer_gift_claims)
      .innerJoin(
        developer_gift_types,
        eq(developer_gift_claims.gift_type_id, developer_gift_types.id),
      )
      .where(eq(developer_gift_claims.user_id, userId))
      .orderBy(desc(developer_gift_claims.claimed_at))

    return rows.map((row) => {
      const status = (row.claim.status ?? "claimed") as DeveloperGiftClaimRow["status"]
      const kindRaw = row.gift.gift_type
      const giftKind: DeveloperGiftClaimRow["giftKind"] =
        kindRaw === "balance" || kindRaw === "credits" || kindRaw === "features"
          ? kindRaw
          : "balance"
      return {
        id: row.claim.id,
        giftTypeId: row.gift.id,
        giftName: row.gift.name,
        giftDisplayName: getLocalizedText(row.gift.display_name, "en") || row.gift.name,
        giftKind,
        amountClaimed: Number(row.claim.amount_claimed ?? 0),
        status,
        claimedAt: row.claim.claimed_at ?? new Date().toISOString(),
        processedAt: row.claim.processed_at,
      }
    })
  } catch (err) {
    console.error("[GIFTS] loadDeveloperGiftClaims failed", err)
    return []
  }
}

async function loadPromotions(): Promise<RechargePromotionRow[]> {
  try {
    const rows = await db
      .select()
      .from(recharge_promotions)
      .orderBy(desc(recharge_promotions.created_at))

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      displayName: getLocalizedText(r.display_name, "en") || r.name,
      description:
        r.description !== null && r.description !== undefined
          ? getLocalizedText(r.description, "en") || String(r.description)
          : null,
      promotionType: isPromotionType(r.promotion_type)
        ? r.promotion_type
        : "special",
      discountRate: r.discount_rate !== null ? Number(r.discount_rate) : null,
      discountAmount:
        r.discount_amount !== null ? Number(r.discount_amount) : null,
      maxDiscount: r.max_discount !== null ? Number(r.max_discount) : null,
      minAmount: r.min_amount !== null ? Number(r.min_amount) : null,
      isActive: r.is_active ?? true,
      validFrom: r.valid_from,
      validUntil: r.valid_until,
      createdAt: r.created_at ?? new Date().toISOString(),
    }))
  } catch (err) {
    console.error("[GIFTS] loadPromotions failed", err)
    return []
  }
}

export async function loadGiftsView(
  searchChannelId: string | null,
): Promise<GiftsView> {
  const scope = await resolveChannelScope(searchChannelId)

  if (!scope.current) {
    return { kind: "no-channel", channels: [] }
  }

  const { userId, sessionClaims } = await auth()
  const role = String(sessionClaims?.metadata?.role ?? "developer")
  const canManageCodes = [
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ].includes(role)
  const canManagePromotions = [
    "administrator",
    "super_admin",
    "creator",
  ].includes(role)

  const channelType = scope.current.channelType ?? "standalone"
  const isStandalone = channelType === "standalone"
  const isModifiable = !scope.current.isSuspended && !scope.current.isHosted

  const [codes, devGifts, promos] = await Promise.all([
    getGiftCodes(scope.userId).catch(() => [] as GiftCode[]),
    userId ? loadDeveloperGiftClaims(userId) : Promise.resolve([]),
    loadPromotions(),
  ])

  return {
    kind: "loaded",
    bundle: {
      ownerId: scope.ownerId,
      channelId: scope.current.id,
      channelName: scope.current.name,
      channelType,
      isStandalone,
      isModifiable,
      canManageCodes,
      canManagePromotions,
      giftCodes: codes.map(toGiftCodeRow),
      developerGifts: devGifts,
      promotions: promos,
    },
    channels: scope.channels.map((b) => ({
      id: b.id,
      name: b.name,
      channelType: b.channelType,
    })),
  }
}
