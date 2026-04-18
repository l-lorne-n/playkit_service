"use server"

import { revalidatePath } from "next/cache"
import { db, games } from "@playkit/db"
import { eq, sql } from "@playkit/db/orm"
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
import { SetBillingModeSchema, type SetBillingModeInput } from "./_schemas"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

/**
 * 设置当前 Build 的付费模式（billing_to + billing_mode）。
 * 权限：登录用户必须是 Build 的 owner。
 */
export async function setBillingModeAction(
  input: SetBillingModeInput,
): Promise<
  ActionResult<{
    buildId: string
    billingTo: "player" | "developer"
    billingMode: "on_demand" | "iap" | "free"
  }>
> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(SetBillingModeSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertBuildOwnership(data.buildId)
  if (!ownership) return fail("NOT_FOUND", "Build 不存在或无权限")

  if (ownership.build.isSuspended) {
    return fail("FORBIDDEN", "Build 已被暂停，无法修改")
  }
  if (ownership.build.isHosted) {
    return fail("FORBIDDEN", "Build 处于托管状态，无法修改")
  }

  try {
    await db
      .update(games)
      .set({
        billing_to: data.billingTo,
        billing_mode: data.billingMode,
        updated_at: sql`CURRENT_TIMESTAMP`,
      })
      .where(eq(games.id, data.buildId))

    await writeAudit(actor, {
      action: "billing_mode_set",
      targetType: "game",
      targetId: data.buildId,
      details: {
        billingTo: data.billingTo,
        billingMode: data.billingMode,
        from: {
          billingTo: ownership.build.billingTo,
          billingMode: ownership.build.billingMode,
        },
      },
    })

    revalidatePath("/monetize/mode")
    revalidatePath("/monetize/iap")
    revalidatePath("/monetize/currency")
    revalidatePath("/monetize/gifts")

    return ok({
      buildId: data.buildId,
      billingTo: data.billingTo,
      billingMode: data.billingMode,
    })
  } catch (err) {
    console.error("[ACTION] setBillingModeAction failed", err)
    return fail("INTERNAL", "设置付费模式失败")
  }
}
