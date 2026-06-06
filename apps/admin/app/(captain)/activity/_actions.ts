"use server"

import { revalidatePath } from "next/cache"
import {
  createGiftCode,
  db,
  deactivateGiftCode,
  reactivateGiftCode,
  updateGiftCode,
  getGiftCodeById,
  getGiftCodeRedemptions,
  developer_gift_claims,
  developer_gift_types,
  recharge_promotions,
} from "@playkit/db"
import { and, eq, ne, sql } from "@playkit/db/orm"
import {
  CreateDeveloperGiftTypeSchema,
  CreateGiftCodeSchema,
  CreateRechargePromotionSchema,
  DeactivateGiftCodeSchema,
  ReactivateGiftCodeSchema,
  UpdateGiftCodeSchema,
  ListGiftCodeRedemptionsSchema,
  DeleteDeveloperGiftTypeSchema,
  DeletePromotionSchema,
  TogglePromotionSchema,
  UpdateDeveloperGiftTypeSchema,
  UpdateRechargePromotionSchema,
  type CreateDeveloperGiftTypeInput,
  type CreateGiftCodeInput,
  type CreateRechargePromotionInput,
  type DeactivateGiftCodeInput,
  type ReactivateGiftCodeInput,
  type UpdateGiftCodeInput,
  type ListGiftCodeRedemptionsInput,
  type DeleteDeveloperGiftTypeInput,
  type DeletePromotionInput,
  type TogglePromotionInput,
  type UpdateDeveloperGiftTypeInput,
  type UpdateRechargePromotionInput,
} from "./_schemas"
import type { GiftCodeRedemptionRow } from "./_types"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { requireActorPlatformRole, isActor } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

const GIFT_CODE_ROLES = [
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

const ADMIN_ROLES = ["administrator", "super_admin", "creator"] as const

/* ====================== 玩家礼品码 ====================== */

export async function createGiftCodeAction(
  input: CreateGiftCodeInput,
): Promise<
  ActionResult<{
    id: string
    code: string
    credits: number
    maxUses: number
    expiresAt: string | null
  }>
> {
  const actor = await requireActorPlatformRole([...GIFT_CODE_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateGiftCodeSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    let expiresAt: string | undefined
    if (data.expiresInDays > 0) {
      const d = new Date()
      d.setDate(d.getDate() + data.expiresInDays)
      expiresAt = d.toISOString()
    }

    const created = await createGiftCode(
      data.credits,
      data.maxUses,
      actor.userId,
      expiresAt,
    )

    await writeAudit(actor, {
      action: "gift_code_create",
      targetType: "gift_code",
      targetId: created.id,
      details: {
        code: created.code,
        credits: data.credits,
        maxUses: data.maxUses,
        expiresAt: created.expires_at ?? null,
      },
    })

    revalidatePath("/activity")
    return ok({
      id: created.id,
      code: created.code,
      credits: Number(created.credits ?? 0),
      maxUses: Number(created.max_uses ?? 0),
      expiresAt: created.expires_at ?? null,
    })
  } catch (err) {
    console.error("[ACTION] createGiftCodeAction 失败", err)
    return fail("INTERNAL", "创建礼品码失败")
  }
}

export async function deactivateGiftCodeAction(
  input: DeactivateGiftCodeInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...GIFT_CODE_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(DeactivateGiftCodeSchema, input)
  if (!parsed.ok) return parsed
  const { id } = parsed.data

  try {
    const updated = await deactivateGiftCode(id, actor.userId)
    await writeAudit(actor, {
      action: "gift_code_deactivate",
      targetType: "gift_code",
      targetId: id,
      details: { code: updated.code },
    })
    revalidatePath("/activity")
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] deactivateGiftCodeAction 失败", err)
    return fail("INTERNAL", "停用礼品码失败")
  }
}

export async function updateGiftCodeAction(
  input: UpdateGiftCodeInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...GIFT_CODE_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateGiftCodeSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    // 不允许把最大使用次数改到低于已使用次数，否则破坏容量不变量（如 10/1）。
    const existing = await getGiftCodeById(data.id)
    if (!existing) return fail("NOT_FOUND", "礼品码不存在")
    const currentUses = Number(existing.current_uses ?? 0)
    if (data.maxUses < currentUses) {
      return fail(
        "VALIDATION",
        `最大使用次数不能小于已使用次数（${currentUses}）`,
      )
    }

    // undefined = 保持不变；null = 永不过期；string = 新的过期时间
    let expiresAt: string | null | undefined = undefined
    if (data.expiresInDays === 0) {
      expiresAt = null
    } else if (data.expiresInDays > 0) {
      const d = new Date()
      d.setDate(d.getDate() + data.expiresInDays)
      expiresAt = d.toISOString()
    }

    await updateGiftCode(data.id, {
      credits: data.credits,
      maxUses: data.maxUses,
      expiresAt,
    })

    await writeAudit(actor, {
      action: "gift_code_update",
      targetType: "gift_code",
      targetId: data.id,
      details: { credits: data.credits, maxUses: data.maxUses, expiresAt },
    })

    revalidatePath("/activity")
    return ok({ id: data.id })
  } catch (err) {
    console.error("[ACTION] updateGiftCodeAction 失败", err)
    return fail("INTERNAL", "更新礼品码失败")
  }
}

export async function reactivateGiftCodeAction(
  input: ReactivateGiftCodeInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...GIFT_CODE_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(ReactivateGiftCodeSchema, input)
  if (!parsed.ok) return parsed
  const { id } = parsed.data

  try {
    const updated = await reactivateGiftCode(id)
    await writeAudit(actor, {
      action: "gift_code_reactivate",
      targetType: "gift_code",
      targetId: id,
      details: { code: updated.code },
    })
    revalidatePath("/activity")
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] reactivateGiftCodeAction 失败", err)
    return fail("INTERNAL", "重新启用礼品码失败")
  }
}

export async function listGiftCodeRedemptionsAction(
  input: ListGiftCodeRedemptionsInput,
): Promise<ActionResult<GiftCodeRedemptionRow[]>> {
  const actor = await requireActorPlatformRole([...GIFT_CODE_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(ListGiftCodeRedemptionsSchema, input)
  if (!parsed.ok) return parsed

  try {
    const rows = await getGiftCodeRedemptions(parsed.data.giftCodeId)
    return ok(
      rows.map((r) => ({
        id: r.id,
        userId: r.user_id,
        creditsReceived: Number(r.credits_received ?? 0),
        redeemedAt: r.redeemed_at ?? null,
      })),
    )
  } catch (err) {
    console.error("[ACTION] listGiftCodeRedemptionsAction 失败", err)
    return fail("INTERNAL", "加载领取记录失败")
  }
}

/* ====================== 开发者礼品类型 ====================== */

export async function createDeveloperGiftTypeAction(
  input: CreateDeveloperGiftTypeInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...ADMIN_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateDeveloperGiftTypeSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const existing = await db
      .select({ id: developer_gift_types.id })
      .from(developer_gift_types)
      .where(eq(developer_gift_types.name, data.name))
    if (existing.length > 0) {
      return fail("CONFLICT", "礼物名称已存在")
    }

    const result = await db
      .insert(developer_gift_types)
      .values({
        name: data.name,
        display_name: data.displayName,
        description: data.description ?? null,
        gift_type: data.giftType,
        amount: String(data.amount),
        auto_claim: data.autoClaim,
        is_active: data.isActive,
        claim_condition: data.claimCondition,
      })
      .returning({ id: developer_gift_types.id })

    const id = result[0]?.id
    if (!id) return fail("INTERNAL", "创建礼物类型失败")

    await writeAudit(actor, {
      action: "developer_gift_type_create",
      targetType: "developer_gift_type",
      targetId: id,
      details: { name: data.name, giftType: data.giftType, amount: data.amount },
    })

    revalidatePath("/activity")
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] createDeveloperGiftTypeAction 失败", err)
    return fail("INTERNAL", "创建礼物类型失败")
  }
}

export async function updateDeveloperGiftTypeAction(
  input: UpdateDeveloperGiftTypeInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...ADMIN_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateDeveloperGiftTypeSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const existing = await db
      .select({ id: developer_gift_types.id })
      .from(developer_gift_types)
      .where(eq(developer_gift_types.id, data.id))
    if (existing.length === 0) return fail("NOT_FOUND", "礼物类型不存在")

    const nameConflict = await db
      .select({ id: developer_gift_types.id })
      .from(developer_gift_types)
      .where(
        and(
          eq(developer_gift_types.name, data.name),
          ne(developer_gift_types.id, data.id),
        ),
      )
    if (nameConflict.length > 0) {
      return fail("CONFLICT", "礼物名称已被其他礼物占用")
    }

    await db
      .update(developer_gift_types)
      .set({
        name: data.name,
        display_name: data.displayName,
        description: data.description ?? null,
        gift_type: data.giftType,
        amount: String(data.amount),
        auto_claim: data.autoClaim,
        is_active: data.isActive,
        claim_condition: data.claimCondition,
        updated_at: sql`CURRENT_TIMESTAMP`,
      })
      .where(eq(developer_gift_types.id, data.id))

    await writeAudit(actor, {
      action: "developer_gift_type_update",
      targetType: "developer_gift_type",
      targetId: data.id,
      details: { name: data.name, giftType: data.giftType, amount: data.amount },
    })

    revalidatePath("/activity")
    return ok({ id: data.id })
  } catch (err) {
    console.error("[ACTION] updateDeveloperGiftTypeAction 失败", err)
    return fail("INTERNAL", "更新礼物类型失败")
  }
}

export async function deleteDeveloperGiftTypeAction(
  input: DeleteDeveloperGiftTypeInput,
): Promise<ActionResult<{ id: string; disabled: boolean }>> {
  const actor = await requireActorPlatformRole([...ADMIN_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(DeleteDeveloperGiftTypeSchema, input)
  if (!parsed.ok) return parsed
  const { id } = parsed.data

  try {
    const existing = await db
      .select({ id: developer_gift_types.id })
      .from(developer_gift_types)
      .where(eq(developer_gift_types.id, id))
    if (existing.length === 0) return fail("NOT_FOUND", "礼物类型不存在")

    const hasClaims = await db
      .select({ id: developer_gift_claims.id })
      .from(developer_gift_claims)
      .where(eq(developer_gift_claims.gift_type_id, id))
      .limit(1)

    if (hasClaims.length > 0) {
      await db
        .update(developer_gift_types)
        .set({ is_active: false, updated_at: sql`CURRENT_TIMESTAMP` })
        .where(eq(developer_gift_types.id, id))

      await writeAudit(actor, {
        action: "developer_gift_type_disable",
        targetType: "developer_gift_type",
        targetId: id,
        details: { reason: "存在领取记录，改为停用" },
      })
      revalidatePath("/activity")
      return ok({ id, disabled: true })
    }

    await db
      .delete(developer_gift_types)
      .where(eq(developer_gift_types.id, id))

    await writeAudit(actor, {
      action: "developer_gift_type_delete",
      targetType: "developer_gift_type",
      targetId: id,
    })

    revalidatePath("/activity")
    return ok({ id, disabled: false })
  } catch (err) {
    console.error("[ACTION] deleteDeveloperGiftTypeAction 失败", err)
    return fail("INTERNAL", "删除礼物类型失败")
  }
}

/* ====================== 充值活动 ====================== */

export async function createRechargePromotionAction(
  input: CreateRechargePromotionInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...ADMIN_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateRechargePromotionSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const existing = await db
      .select({ id: recharge_promotions.id })
      .from(recharge_promotions)
      .where(eq(recharge_promotions.name, data.name))
    if (existing.length > 0) return fail("CONFLICT", "活动名称已存在")

    const result = await db
      .insert(recharge_promotions)
      .values({
        name: data.name,
        display_name: data.displayName,
        description: data.description ?? null,
        promotion_type: data.promotionType,
        discount_rate:
          data.discountRate != null ? String(data.discountRate) : null,
        discount_amount:
          data.discountAmount != null ? String(data.discountAmount) : null,
        max_discount:
          data.maxDiscount != null ? String(data.maxDiscount) : null,
        min_amount: data.minAmount != null ? String(data.minAmount) : null,
        is_active: data.isActive,
        valid_from: data.validFrom ?? null,
        valid_until: data.validUntil ?? null,
      })
      .returning({ id: recharge_promotions.id })

    const id = result[0]?.id
    if (!id) return fail("INTERNAL", "创建充值活动失败")

    await writeAudit(actor, {
      action: "recharge_promotion_create",
      targetType: "recharge_promotion",
      targetId: id,
      details: { name: data.name, type: data.promotionType },
    })

    revalidatePath("/activity")
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] createRechargePromotionAction 失败", err)
    return fail("INTERNAL", "创建充值活动失败")
  }
}

export async function updateRechargePromotionAction(
  input: UpdateRechargePromotionInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...ADMIN_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateRechargePromotionSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const nameConflict = await db
      .select({ id: recharge_promotions.id })
      .from(recharge_promotions)
      .where(
        and(
          eq(recharge_promotions.name, data.name),
          ne(recharge_promotions.id, data.id),
        ),
      )
    if (nameConflict.length > 0) return fail("CONFLICT", "活动名称已被占用")

    const updated = await db
      .update(recharge_promotions)
      .set({
        name: data.name,
        display_name: data.displayName,
        description: data.description ?? null,
        promotion_type: data.promotionType,
        discount_rate:
          data.discountRate != null ? String(data.discountRate) : null,
        discount_amount:
          data.discountAmount != null ? String(data.discountAmount) : null,
        max_discount:
          data.maxDiscount != null ? String(data.maxDiscount) : null,
        min_amount: data.minAmount != null ? String(data.minAmount) : null,
        is_active: data.isActive,
        valid_from: data.validFrom ?? null,
        valid_until: data.validUntil ?? null,
        updated_at: sql`CURRENT_TIMESTAMP`,
      })
      .where(eq(recharge_promotions.id, data.id))
      .returning({ id: recharge_promotions.id })

    if (updated.length === 0) return fail("NOT_FOUND", "活动不存在")

    await writeAudit(actor, {
      action: "recharge_promotion_update",
      targetType: "recharge_promotion",
      targetId: data.id,
      details: { name: data.name },
    })

    revalidatePath("/activity")
    return ok({ id: data.id })
  } catch (err) {
    console.error("[ACTION] updateRechargePromotionAction 失败", err)
    return fail("INTERNAL", "更新充值活动失败")
  }
}

export async function toggleRechargePromotionAction(
  input: TogglePromotionInput,
): Promise<ActionResult<{ id: string; isActive: boolean }>> {
  const actor = await requireActorPlatformRole([...ADMIN_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(TogglePromotionSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const updated = await db
      .update(recharge_promotions)
      .set({ is_active: data.isActive, updated_at: sql`CURRENT_TIMESTAMP` })
      .where(eq(recharge_promotions.id, data.id))
      .returning({ id: recharge_promotions.id, is_active: recharge_promotions.is_active })

    if (updated.length === 0) return fail("NOT_FOUND", "活动不存在")

    await writeAudit(actor, {
      action: data.isActive
        ? "recharge_promotion_activate"
        : "recharge_promotion_deactivate",
      targetType: "recharge_promotion",
      targetId: data.id,
    })

    revalidatePath("/activity")
    return ok({ id: data.id, isActive: Boolean(updated[0]?.is_active) })
  } catch (err) {
    console.error("[ACTION] toggleRechargePromotionAction 失败", err)
    return fail("INTERNAL", "切换活动状态失败")
  }
}

export async function deleteRechargePromotionAction(
  input: DeletePromotionInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...ADMIN_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(DeletePromotionSchema, input)
  if (!parsed.ok) return parsed
  const { id } = parsed.data

  try {
    const deleted = await db
      .delete(recharge_promotions)
      .where(eq(recharge_promotions.id, id))
      .returning({ id: recharge_promotions.id })

    if (deleted.length === 0) return fail("NOT_FOUND", "活动不存在")

    await writeAudit(actor, {
      action: "recharge_promotion_delete",
      targetType: "recharge_promotion",
      targetId: id,
    })

    revalidatePath("/activity")
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] deleteRechargePromotionAction 失败", err)
    return fail("INTERNAL", "删除充值活动失败")
  }
}
