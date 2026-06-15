"use server"

import { revalidatePath } from "next/cache"
import { db, games } from "@playkit/db"
import { eq, sql } from "@playkit/db/orm"
import {
  fail,
  isActor,
  ok,
  requireActorPlatformRole,
  validate,
  writeAudit,
  type ActionResult,
} from "@playkit/console/server"
import { assertChannelOwnership } from "../_lib/resolve-channel"
import { SetBillingModeSchema, type SetBillingModeInput } from "./_schemas"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

/**
 * 设置当前 Channel 的付费模式（billing_to + billing_mode）。
 * 权限：登录用户必须是 Channel 的 owner。
 */
export async function setBillingModeAction(
  input: SetBillingModeInput,
): Promise<
  ActionResult<{
    channelId: string
    billingTo: "player" | "developer"
    billingMode: "on_demand" | "iap" | "free"
    blockPlayerAiAccess: boolean
  }>
> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(SetBillingModeSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId, { scope: "game:edit" })
  if (!ownership) return fail("NOT_FOUND", "Channel 不存在或无权限")

  if (ownership.channel.isSuspended) {
    return fail("FORBIDDEN", "Channel 已被暂停，无法修改")
  }
  if (ownership.channel.isHosted) {
    return fail("FORBIDDEN", "Channel 处于托管状态，无法修改")
  }

  try {
    await db
      .update(games)
      .set({
        billing_to: data.billingTo,
        billing_mode: data.billingMode,
        block_player_ai_access: data.blockPlayerAiAccess,
        updated_at: sql`CURRENT_TIMESTAMP`,
      })
      .where(eq(games.id, data.channelId))

    await writeAudit(actor, {
      action: "billing_mode_set",
      targetType: "game",
      targetId: data.channelId,
      details: {
        billingTo: data.billingTo,
        billingMode: data.billingMode,
        blockPlayerAiAccess: data.blockPlayerAiAccess,
        from: {
          billingTo: ownership.channel.billingTo,
          billingMode: ownership.channel.billingMode,
          blockPlayerAiAccess: ownership.channel.blockPlayerAiAccess,
        },
      },
    })

    revalidatePath("/monetize/mode")
    revalidatePath("/monetize/iap")
    revalidatePath("/monetize/currency")
    revalidatePath("/monetize/incentives")

    return ok({
      channelId: data.channelId,
      billingTo: data.billingTo,
      billingMode: data.billingMode,
      blockPlayerAiAccess: data.blockPlayerAiAccess,
    })
  } catch (err) {
    console.error("[ACTION] setBillingModeAction failed", err)
    return fail("INTERNAL", "设置付费模式失败")
  }
}
