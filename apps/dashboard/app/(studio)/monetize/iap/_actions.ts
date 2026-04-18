"use server"

import { revalidatePath } from "next/cache"
import {
  createIapProduct,
  deleteIapProduct,
  getIapProduct,
  toggleIapProductActive,
  updateIapProduct,
} from "@playkit/db"
import {
  fail,
  isActor,
  ok,
  requireActorRole,
  validate,
  writeAudit,
  type ActionResult,
} from "@playkit/console/server"
import { assertBuildOwnership } from "../_lib/resolve-build"
import {
  CreateIapSchema,
  DeleteIapSchema,
  ToggleIapActiveSchema,
  UpdateIapSchema,
  type CreateIapInput,
  type DeleteIapInput,
  type ToggleIapActiveInput,
  type UpdateIapInput,
} from "./_schemas"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

function revalidate() {
  revalidatePath("/monetize/iap")
}

export async function createIapAction(
  input: CreateIapInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateIapSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertBuildOwnership(data.buildId)
  if (!ownership) return fail("NOT_FOUND", "Build 不存在或无权限")
  if (ownership.build.isSuspended)
    return fail("FORBIDDEN", "Build 已被暂停")
  if (ownership.build.isHosted)
    return fail("FORBIDDEN", "Build 处于托管状态")

  try {
    const created = await createIapProduct(data.buildId, {
      sku: data.sku,
      name: data.name,
      description: data.description ?? undefined,
      price_usd: data.priceUsd,
      recharge_rate: data.rechargeRate,
      platform_product_id: data.platformProductId ?? undefined,
      is_active: data.isActive,
    })

    await writeAudit(actor, {
      action: "iap_product_create",
      targetType: "iap_product",
      targetId: created.id,
      details: {
        buildId: data.buildId,
        sku: data.sku,
        priceUsd: data.priceUsd,
        rechargeRate: data.rechargeRate,
      },
    })

    revalidate()
    return ok({ id: created.id })
  } catch (err) {
    console.error("[ACTION] createIapAction failed", err)
    const msg = err instanceof Error ? err.message : "创建内购商品失败"
    if (msg.includes("already exists")) return fail("CONFLICT", msg)
    return fail("INTERNAL", msg)
  }
}

export async function updateIapAction(
  input: UpdateIapInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateIapSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertBuildOwnership(data.buildId)
  if (!ownership) return fail("NOT_FOUND", "Build 不存在或无权限")
  if (ownership.build.isSuspended)
    return fail("FORBIDDEN", "Build 已被暂停")
  if (ownership.build.isHosted)
    return fail("FORBIDDEN", "Build 处于托管状态")

  const existing = await getIapProduct(data.productId)
  if (!existing || existing.game_id !== data.buildId) {
    return fail("NOT_FOUND", "内购商品不存在")
  }

  try {
    const updated = await updateIapProduct(data.productId, {
      sku: data.sku,
      name: data.name,
      description: data.description ?? null,
      price_usd: data.priceUsd,
      recharge_rate: data.rechargeRate,
      platform_product_id: data.platformProductId ?? null,
      is_active: data.isActive,
    })

    await writeAudit(actor, {
      action: "iap_product_update",
      targetType: "iap_product",
      targetId: data.productId,
      details: {
        buildId: data.buildId,
        sku: data.sku,
        priceUsd: data.priceUsd,
        rechargeRate: data.rechargeRate,
      },
    })

    revalidate()
    return ok({ id: updated.id })
  } catch (err) {
    console.error("[ACTION] updateIapAction failed", err)
    const msg = err instanceof Error ? err.message : "更新内购商品失败"
    if (msg.includes("already exists")) return fail("CONFLICT", msg)
    return fail("INTERNAL", msg)
  }
}

export async function toggleIapActiveAction(
  input: ToggleIapActiveInput,
): Promise<ActionResult<{ id: string; isActive: boolean }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(ToggleIapActiveSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertBuildOwnership(data.buildId)
  if (!ownership) return fail("NOT_FOUND", "Build 不存在或无权限")

  const existing = await getIapProduct(data.productId)
  if (!existing || existing.game_id !== data.buildId) {
    return fail("NOT_FOUND", "内购商品不存在")
  }

  try {
    const updated = await toggleIapProductActive(data.productId)

    await writeAudit(actor, {
      action: data.isActive ? "iap_product_activate" : "iap_product_deactivate",
      targetType: "iap_product",
      targetId: data.productId,
      details: { buildId: data.buildId },
    })

    revalidate()
    return ok({ id: data.productId, isActive: updated.is_active })
  } catch (err) {
    console.error("[ACTION] toggleIapActiveAction failed", err)
    return fail("INTERNAL", "切换商品状态失败")
  }
}

export async function deleteIapAction(
  input: DeleteIapInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(DeleteIapSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertBuildOwnership(data.buildId)
  if (!ownership) return fail("NOT_FOUND", "Build 不存在或无权限")
  if (ownership.build.isSuspended)
    return fail("FORBIDDEN", "Build 已被暂停")
  if (ownership.build.isHosted)
    return fail("FORBIDDEN", "Build 处于托管状态")

  const existing = await getIapProduct(data.productId)
  if (!existing || existing.game_id !== data.buildId) {
    return fail("NOT_FOUND", "内购商品不存在")
  }

  try {
    const deleted = await deleteIapProduct(data.productId)
    if (!deleted) return fail("INTERNAL", "删除内购商品失败")

    await writeAudit(actor, {
      action: "iap_product_delete",
      targetType: "iap_product",
      targetId: data.productId,
      details: { buildId: data.buildId, sku: existing.sku },
    })

    revalidate()
    return ok({ id: data.productId })
  } catch (err) {
    console.error("[ACTION] deleteIapAction failed", err)
    return fail("INTERNAL", "删除内购商品失败")
  }
}
