"use server"

import { revalidatePath } from "next/cache"
import { updateGameCurrencyConfig } from "@playkit/db"
import {
  fail,
  isActor,
  ok,
  requireActorRole,
  validate,
  writeAudit,
  type ActionResult,
} from "@playkit/console/server"
import { assertChannelOwnership } from "../_lib/resolve-channel"
import { SetCurrencySchema, type SetCurrencyInput } from "./_schemas"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

/**
 * 设置 Channel 的游戏内货币配置：显示汇率 + 欢迎/每日赠金。
 */
export async function setCurrencyAction(
  input: SetCurrencyInput,
): Promise<ActionResult<{ channelId: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(SetCurrencySchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId)
  if (!ownership) return fail("NOT_FOUND", "Channel not found or access denied")

  if (ownership.channel.isSuspended) {
    return fail("FORBIDDEN", "Channel is suspended and cannot be modified")
  }
  if (ownership.channel.isHosted) {
    return fail("FORBIDDEN", "Channel is hosted and cannot be modified")
  }

  try {
    await updateGameCurrencyConfig(data.channelId, {
      usd_to_display_rate: data.usdToDisplayRate,
      welcome_bonus_enabled: data.welcomeBonusEnabled,
      welcome_bonus_usd: data.welcomeBonusUsd,
      daily_bonus_enabled: data.dailyBonusEnabled,
      daily_bonus_usd: data.dailyBonusUsd,
    })

    await writeAudit(actor, {
      action: "game_currency_update",
      targetType: "game",
      targetId: data.channelId,
      details: {
        usdToDisplayRate: data.usdToDisplayRate,
        welcomeBonusEnabled: data.welcomeBonusEnabled,
        welcomeBonusUsd: data.welcomeBonusUsd,
        dailyBonusEnabled: data.dailyBonusEnabled,
        dailyBonusUsd: data.dailyBonusUsd,
      },
    })

    revalidatePath("/monetize/currency")
    revalidatePath("/monetize/iap")

    return ok({ channelId: data.channelId })
  } catch (err) {
    console.error("[ACTION] setCurrencyAction failed", err)
    return fail("INTERNAL", "Failed to update currency configuration")
  }
}
