"use server"

import { revalidatePath } from "next/cache"
import { db } from "@playkit/db"
import { sql } from "@playkit/db/orm"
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
import {
  SetBlockPlayerAccessSchema,
  UpdateInputModerationSchema,
  UpdateOutputModerationSchema,
  type SetBlockPlayerAccessInput,
  type UpdateInputModerationInput,
  type UpdateOutputModerationInput,
} from "./_schemas"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

function revalidate() {
  revalidatePath("/configure/safety")
}

/**
 * 输入审核策略（enable + strategy）。
 * 两个字段打包在同一个 action 里，保证一次性原子写入 + 一次审计记录。
 */
export async function updateInputModerationAction(
  input: UpdateInputModerationInput,
): Promise<ActionResult<{ enabled: boolean; strategy: string }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateInputModerationSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId, { scope: "game:edit" })
  if (!ownership) return fail("NOT_FOUND", "Channel 不存在或无权限")
  if (ownership.channel.isSuspended) return fail("FORBIDDEN", "Channel 已被暂停")
  if (ownership.channel.isHosted) return fail("FORBIDDEN", "Channel 处于托管状态")

  try {
    await db.execute(sql`
      UPDATE games
      SET
        enable_input_moderation = ${data.enabled},
        input_moderation_strategy = ${data.strategy},
        updated_at = NOW()
      WHERE id = ${data.channelId}
    `)

    await writeAudit(actor, {
      action: "configure_input_moderation_update",
      targetType: "game",
      targetId: data.channelId,
      details: { enabled: data.enabled, strategy: data.strategy },
    })

    revalidate()
    return ok({ enabled: data.enabled, strategy: data.strategy })
  } catch (err) {
    console.error("[ACTION] updateInputModerationAction failed", err)
    return fail("INTERNAL", "更新输入审核策略失败")
  }
}

export async function updateOutputModerationAction(
  input: UpdateOutputModerationInput,
): Promise<ActionResult<{ enabled: boolean; strategy: string }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateOutputModerationSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId, { scope: "game:edit" })
  if (!ownership) return fail("NOT_FOUND", "Channel 不存在或无权限")
  if (ownership.channel.isSuspended) return fail("FORBIDDEN", "Channel 已被暂停")
  if (ownership.channel.isHosted) return fail("FORBIDDEN", "Channel 处于托管状态")

  try {
    await db.execute(sql`
      UPDATE games
      SET
        enable_output_moderation = ${data.enabled},
        output_moderation_strategy = ${data.strategy},
        updated_at = NOW()
      WHERE id = ${data.channelId}
    `)

    await writeAudit(actor, {
      action: "configure_output_moderation_update",
      targetType: "game",
      targetId: data.channelId,
      details: { enabled: data.enabled, strategy: data.strategy },
    })

    revalidate()
    return ok({ enabled: data.enabled, strategy: data.strategy })
  } catch (err) {
    console.error("[ACTION] updateOutputModerationAction failed", err)
    return fail("INTERNAL", "更新输出审核策略失败")
  }
}

/**
 * 阻止玩家 Token 访问标准 AI 端点。这只影响带 player scope 的 token，
 * 开发者调用和微后端不受影响（后端路由自行判断）。
 */
export async function setBlockPlayerAccessAction(
  input: SetBlockPlayerAccessInput,
): Promise<ActionResult<{ blocked: boolean }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(SetBlockPlayerAccessSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId, { scope: "game:edit" })
  if (!ownership) return fail("NOT_FOUND", "Channel 不存在或无权限")
  if (ownership.channel.isSuspended) return fail("FORBIDDEN", "Channel 已被暂停")
  if (ownership.channel.isHosted) return fail("FORBIDDEN", "Channel 处于托管状态")

  try {
    await db.execute(sql`
      UPDATE games
      SET
        block_player_ai_access = ${data.blocked},
        updated_at = NOW()
      WHERE id = ${data.channelId}
    `)

    await writeAudit(actor, {
      action: data.blocked
        ? "configure_block_player_ai_enable"
        : "configure_block_player_ai_disable",
      targetType: "game",
      targetId: data.channelId,
      details: { blocked: data.blocked },
    })

    revalidate()
    return ok({ blocked: data.blocked })
  } catch (err) {
    console.error("[ACTION] setBlockPlayerAccessAction failed", err)
    return fail("INTERNAL", "更新访问控制设置失败")
  }
}
