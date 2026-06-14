"use server"

import { revalidatePath } from "next/cache"
import { updateGameCurrencyConfig } from "@playkit/db"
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
import { SetIncentivesSchema, type SetIncentivesInput } from "./_schemas"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

/**
 * 保存 Channel 的欢迎赠金 / 每日赠金设置。
 */
export async function setIncentivesAction(
  input: SetIncentivesInput,
): Promise<ActionResult<{ channelId: string }>> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(SetIncentivesSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId, { scope: "game:edit" })
  if (!ownership) return fail("NOT_FOUND", "Channel not found or access denied")

  if (ownership.channel.isSuspended) {
    return fail("FORBIDDEN", "Channel is suspended and cannot be modified")
  }
  if (ownership.channel.isHosted) {
    return fail("FORBIDDEN", "Channel is hosted and cannot be modified")
  }

  try {
    await updateGameCurrencyConfig(data.channelId, {
      welcome_bonus_enabled: data.welcomeBonusEnabled,
      welcome_bonus_usd: data.welcomeBonusUsd,
      daily_bonus_enabled: data.dailyBonusEnabled,
      daily_bonus_usd: data.dailyBonusUsd,
    })

    await writeAudit(actor, {
      action: "game_incentives_update",
      targetType: "game",
      targetId: data.channelId,
      details: {
        welcomeBonusEnabled: data.welcomeBonusEnabled,
        welcomeBonusUsd: data.welcomeBonusUsd,
        dailyBonusEnabled: data.dailyBonusEnabled,
        dailyBonusUsd: data.dailyBonusUsd,
      },
    })

    revalidatePath("/monetize/incentives")
    revalidatePath("/monetize/currency")

    return ok({ channelId: data.channelId })
  } catch (err) {
    console.error("[ACTION] setIncentivesAction failed", err)
    return fail("INTERNAL", "Failed to update incentives configuration")
  }
}
