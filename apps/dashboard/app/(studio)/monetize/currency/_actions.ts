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
import { assertBuildOwnership } from "../_lib/resolve-build"
import { SetCurrencySchema, type SetCurrencyInput } from "./_schemas"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

/**
 * 设置 Build 的游戏内货币配置：显示汇率 + 欢迎/每日赠金。
 */
export async function setCurrencyAction(
  input: SetCurrencyInput,
): Promise<ActionResult<{ buildId: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(SetCurrencySchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertBuildOwnership(data.buildId)
  if (!ownership) return fail("NOT_FOUND", "Build not found or access denied")

  if (ownership.build.isSuspended) {
    return fail("FORBIDDEN", "Build is suspended and cannot be modified")
  }
  if (ownership.build.isHosted) {
    return fail("FORBIDDEN", "Build is hosted and cannot be modified")
  }

  try {
    await updateGameCurrencyConfig(data.buildId, {
      usd_to_display_rate: data.usdToDisplayRate,
      welcome_bonus_enabled: data.welcomeBonusEnabled,
      welcome_bonus_usd: data.welcomeBonusUsd,
      daily_bonus_enabled: data.dailyBonusEnabled,
      daily_bonus_usd: data.dailyBonusUsd,
    })

    await writeAudit(actor, {
      action: "game_currency_update",
      targetType: "game",
      targetId: data.buildId,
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

    return ok({ buildId: data.buildId })
  } catch (err) {
    console.error("[ACTION] setCurrencyAction failed", err)
    return fail("INTERNAL", "Failed to update currency configuration")
  }
}
