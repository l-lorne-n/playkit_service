import "server-only"

import {
  DEFAULT_USD_TO_DISPLAY_RATE,
  STANDALONE_DISPLAY_RATE,
  ensureGameCurrencyConfig,
} from "@playkit/db"
import { resolveChannelScope } from "../_lib/resolve-channel"
import type { CurrencyView } from "./_types"

export async function loadCurrencyView(
  searchChannelId: string | null,
): Promise<CurrencyView> {
  const scope = await resolveChannelScope(searchChannelId)

  if (!scope.current) {
    return { kind: "no-channel", channels: [] }
  }

  const channelType = scope.current.channelType ?? "standalone"
  const isStandalone = channelType === "standalone"
  const isModifiable = !scope.current.isSuspended && !scope.current.isHosted

  // 在 standalone 模式下汇率固定为 1，不需要创建配置。仍然 ensure 以统一路径。
  const config = await ensureGameCurrencyConfig(scope.current.id)

  const rate = isStandalone
    ? STANDALONE_DISPLAY_RATE
    : Number(config.usd_to_display_rate ?? DEFAULT_USD_TO_DISPLAY_RATE)

  return {
    kind: "loaded",
    bundle: {
      ownerId: scope.ownerId,
      channelId: scope.current.id,
      channelName: scope.current.name,
      channelType,
      isStandalone,
      isModifiable,
      billingMode: scope.current.billingMode,
      usdToDisplayRate: rate,
      welcomeBonusEnabled: Boolean(config.welcome_bonus_enabled),
      welcomeBonusUsd: Number(config.welcome_bonus_usd ?? 0),
      dailyBonusEnabled: Boolean(config.daily_bonus_enabled),
      dailyBonusUsd: Number(config.daily_bonus_usd ?? 0),
    },
    channels: scope.channels.map((b) => ({
      id: b.id,
      name: b.name,
      channelType: b.channelType,
    })),
  }
}
