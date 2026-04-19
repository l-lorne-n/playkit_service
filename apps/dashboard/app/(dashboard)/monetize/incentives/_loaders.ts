import "server-only"

import {
  DEFAULT_USD_TO_DISPLAY_RATE,
  STANDALONE_DISPLAY_RATE,
  ensureGameCurrencyConfig,
} from "@playkit/db"
import { resolveChannelScope } from "../_lib/resolve-channel"
import type { IncentivesView } from "./_types"

export async function loadIncentivesView(
  searchChannelId: string | null,
): Promise<IncentivesView> {
  const scope = await resolveChannelScope(searchChannelId)

  if (!scope.current) {
    return { kind: "no-channel", channels: [] }
  }

  const channelType = scope.current.channelType ?? "standalone"
  const isStandalone = channelType === "standalone"
  const isModifiable = !scope.current.isSuspended && !scope.current.isHosted

  const config = await ensureGameCurrencyConfig(scope.current.id)

  const rate = isStandalone
    ? STANDALONE_DISPLAY_RATE
    : Number(config.usd_to_display_rate ?? DEFAULT_USD_TO_DISPLAY_RATE)

  return {
    kind: "loaded",
    bundle: {
      channelId: scope.current.id,
      channelName: scope.current.name,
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
