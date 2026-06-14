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
  UpdateAlertPrefsSchema,
  UpdateNotificationPrefsSchema,
  type UpdateAlertPrefsInput,
  type UpdateNotificationPrefsInput,
} from "./_schemas"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

function revalidate() {
  revalidatePath("/configure/notifications")
}

/**
 * 所有偏好落在 games.notification_settings JSONB 上。
 *
 * 用 `jsonb_set` 更新子键，保证不会把另一个子键覆盖掉：
 *   - 告警：写入 `alerts`
 *   - 开关：写入 `prefs`
 *
 * 这个列是 0004 迁移引入的；生产上还没迁移的环境会在 UPDATE 时抛错 —— 我们
 * catch 住并回 INTERNAL，UI 会显示错误 toast，旧 REST 路径不受影响（forward compat）。
 */

export async function updateAlertPrefsAction(
  input: UpdateAlertPrefsInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateAlertPrefsSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId, { scope: "game:edit" })
  if (!ownership) return fail("NOT_FOUND", "Channel 不存在或无权限")
  if (ownership.channel.isSuspended) return fail("FORBIDDEN", "Channel 已被暂停")
  if (ownership.channel.isHosted) return fail("FORBIDDEN", "Channel 处于托管状态")

  const value = {
    webhookUrl: data.webhookUrl,
    email: data.email,
    spendThresholdUsd: data.spendThresholdUsd,
    dailyBudgetUsd: data.dailyBudgetUsd,
  }

  try {
    await db.execute(sql`
      UPDATE games
      SET notification_settings = jsonb_set(
        COALESCE(notification_settings, '{}'::jsonb),
        '{alerts}',
        ${JSON.stringify(value)}::jsonb,
        true
      ),
      updated_at = NOW()
      WHERE id = ${data.channelId}
    `)

    await writeAudit(actor, {
      action: "configure_alert_prefs_update",
      targetType: "game",
      targetId: data.channelId,
      details: {
        hasWebhook: data.webhookUrl.length > 0,
        hasEmail: data.email.length > 0,
        spendThresholdUsd: data.spendThresholdUsd,
        dailyBudgetUsd: data.dailyBudgetUsd,
      },
    })

    revalidate()
    return ok({ id: data.channelId })
  } catch (err) {
    console.error("[ACTION] updateAlertPrefsAction failed", err)
    return fail("INTERNAL", "更新告警偏好失败")
  }
}

export async function updateNotificationPrefsAction(
  input: UpdateNotificationPrefsInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateNotificationPrefsSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId, { scope: "game:edit" })
  if (!ownership) return fail("NOT_FOUND", "Channel 不存在或无权限")
  if (ownership.channel.isSuspended) return fail("FORBIDDEN", "Channel 已被暂停")
  if (ownership.channel.isHosted) return fail("FORBIDDEN", "Channel 处于托管状态")

  const value = {
    devGifts: data.devGifts,
    billing: data.billing,
    modelAvailability: data.modelAvailability,
  }

  try {
    await db.execute(sql`
      UPDATE games
      SET notification_settings = jsonb_set(
        COALESCE(notification_settings, '{}'::jsonb),
        '{prefs}',
        ${JSON.stringify(value)}::jsonb,
        true
      ),
      updated_at = NOW()
      WHERE id = ${data.channelId}
    `)

    await writeAudit(actor, {
      action: "configure_notification_prefs_update",
      targetType: "game",
      targetId: data.channelId,
      details: value,
    })

    revalidate()
    return ok({ id: data.channelId })
  } catch (err) {
    console.error("[ACTION] updateNotificationPrefsAction failed", err)
    return fail("INTERNAL", "更新通知偏好失败")
  }
}
