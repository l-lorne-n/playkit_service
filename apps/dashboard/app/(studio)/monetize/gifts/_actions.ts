"use server"

import { revalidatePath } from "next/cache"
import {
  createGiftCode as dbCreateGiftCode,
  deactivateGiftCode,
  db,
  gift_codes,
  recharge_promotions,
} from "@playkit/db"
import { eq } from "@playkit/db/orm"
import {
  fail,
  isActor,
  ok,
  requireActorRole,
  validate,
  writeAudit,
  type ActionResult,
} from "@playkit/console/server"
import {
  CreateGiftCodeSchema,
  CreatePromotionSchema,
  DeleteGiftCodeSchema,
  DeletePromotionSchema,
  DisableGiftCodeSchema,
  TogglePromotionSchema,
  UpdatePromotionSchema,
  type CreateGiftCodeInput,
  type CreatePromotionInput,
  type DeleteGiftCodeInput,
  type DeletePromotionInput,
  type DisableGiftCodeInput,
  type TogglePromotionInput,
  type UpdatePromotionInput,
} from "./_schemas"

const CODE_ROLES = ["maintainer", "administrator", "super_admin", "creator"] as const
const PROMO_ROLES = ["administrator", "super_admin", "creator"] as const

function revalidate() {
  revalidatePath("/monetize/gifts")
}

/* ----------------- Gift codes ----------------- */

export async function createGiftCodeAction(
  input: CreateGiftCodeInput,
): Promise<ActionResult<{ id: string; code: string }>> {
  const actor = await requireActorRole([...CODE_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateGiftCodeSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const expiresAt =
      data.expiresInDays > 0
        ? new Date(Date.now() + data.expiresInDays * 86400_000).toISOString()
        : undefined
    const row = await dbCreateGiftCode(
      data.creditsUsd,
      data.maxUses,
      actor.userId,
      expiresAt,
    )
    await writeAudit(actor, {
      action: "gift_code_create",
      targetType: "gift_code",
      targetId: row.id,
      details: {
        creditsUsd: data.creditsUsd,
        maxUses: data.maxUses,
        expiresInDays: data.expiresInDays,
      },
    })
    revalidate()
    return ok({ id: row.id, code: row.code })
  } catch (err) {
    console.error("[ACTION] createGiftCodeAction failed", err)
    return fail("INTERNAL", "Failed to create gift code")
  }
}

export async function disableGiftCodeAction(
  input: DisableGiftCodeInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorRole([...CODE_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(DisableGiftCodeSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await deactivateGiftCode(data.id, actor.userId)
    await writeAudit(actor, {
      action: "gift_code_disable",
      targetType: "gift_code",
      targetId: data.id,
    })
    revalidate()
    return ok({ id: data.id })
  } catch (err) {
    console.error("[ACTION] disableGiftCodeAction failed", err)
    return fail("INTERNAL", "Failed to disable gift code")
  }
}

export async function deleteGiftCodeAction(
  input: DeleteGiftCodeInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorRole([...CODE_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(DeleteGiftCodeSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await db.delete(gift_codes).where(eq(gift_codes.id, data.id))
    await writeAudit(actor, {
      action: "gift_code_delete",
      targetType: "gift_code",
      targetId: data.id,
    })
    revalidate()
    return ok({ id: data.id })
  } catch (err) {
    console.error("[ACTION] deleteGiftCodeAction failed", err)
    return fail("INTERNAL", "Failed to delete gift code")
  }
}

/* ----------------- Recharge promotions ----------------- */

function toPromotionRow(data: Omit<CreatePromotionInput, "name"> & { name: string }) {
  return {
    name: data.name,
    display_name: data.displayName,
    description: data.description ?? null,
    promotion_type: data.promotionType,
    discount_rate:
      data.discountRate !== null && data.discountRate !== undefined
        ? data.discountRate.toString()
        : null,
    discount_amount:
      data.discountAmount !== null && data.discountAmount !== undefined
        ? data.discountAmount.toString()
        : null,
    max_discount:
      data.maxDiscount !== null && data.maxDiscount !== undefined
        ? data.maxDiscount.toString()
        : null,
    min_amount:
      data.minAmount !== null && data.minAmount !== undefined
        ? data.minAmount.toString()
        : null,
    is_active: data.isActive,
    valid_from: data.validFrom ?? null,
    valid_until: data.validUntil ?? null,
  }
}

export async function createPromotionAction(
  input: CreatePromotionInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorRole([...PROMO_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(CreatePromotionSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const inserted = await db
      .insert(recharge_promotions)
      .values(toPromotionRow(data))
      .returning({ id: recharge_promotions.id })

    const id = inserted[0]?.id
    if (!id) return fail("INTERNAL", "Failed to create promotion")

    await writeAudit(actor, {
      action: "recharge_promotion_create",
      targetType: "recharge_promotion",
      targetId: id,
      details: { name: data.name, type: data.promotionType },
    })
    revalidate()
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] createPromotionAction failed", err)
    return fail("INTERNAL", "Failed to create promotion")
  }
}

export async function updatePromotionAction(
  input: UpdatePromotionInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorRole([...PROMO_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdatePromotionSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data
  const { id, ...rest } = data

  try {
    await db
      .update(recharge_promotions)
      .set(toPromotionRow(rest))
      .where(eq(recharge_promotions.id, id))

    await writeAudit(actor, {
      action: "recharge_promotion_update",
      targetType: "recharge_promotion",
      targetId: id,
      details: { name: data.name, type: data.promotionType },
    })
    revalidate()
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] updatePromotionAction failed", err)
    return fail("INTERNAL", "Failed to update promotion")
  }
}

export async function togglePromotionAction(
  input: TogglePromotionInput,
): Promise<ActionResult<{ id: string; isActive: boolean }>> {
  const actor = await requireActorRole([...PROMO_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(TogglePromotionSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await db
      .update(recharge_promotions)
      .set({ is_active: data.isActive })
      .where(eq(recharge_promotions.id, data.id))

    await writeAudit(actor, {
      action: data.isActive
        ? "recharge_promotion_activate"
        : "recharge_promotion_deactivate",
      targetType: "recharge_promotion",
      targetId: data.id,
    })
    revalidate()
    return ok({ id: data.id, isActive: data.isActive })
  } catch (err) {
    console.error("[ACTION] togglePromotionAction failed", err)
    return fail("INTERNAL", "Failed to toggle promotion status")
  }
}

export async function deletePromotionAction(
  input: DeletePromotionInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorRole([...PROMO_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(DeletePromotionSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await db.delete(recharge_promotions).where(eq(recharge_promotions.id, data.id))
    await writeAudit(actor, {
      action: "recharge_promotion_delete",
      targetType: "recharge_promotion",
      targetId: data.id,
    })
    revalidate()
    return ok({ id: data.id })
  } catch (err) {
    console.error("[ACTION] deletePromotionAction failed", err)
    return fail("INTERNAL", "Failed to delete promotion")
  }
}
