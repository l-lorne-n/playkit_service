import "server-only"

import { resolveChannelScope } from "../_lib/resolve-channel"
import { getGameById } from "@playkit/db"
import type { ModerationStrategy, SafetyView } from "./_types"

/**
 * DB 里历史上用过 `flag` 作为中间态，新模型统一到 `error / warn / pass`。
 * 读出时把 `flag` 规整成 `warn`，空值/陌生值统一落回 `error`（最严格）。
 */
function normalizeStrategy(value: unknown): ModerationStrategy {
  if (value === "warn" || value === "flag") return "warn"
  if (value === "pass") return "pass"
  return "error"
}

export async function loadSafetyView(
  searchChannelId: string | null,
): Promise<SafetyView> {
  const scope = await resolveChannelScope(searchChannelId)

  if (!scope.current) {
    return { kind: "no-channel", channels: [] }
  }

  // 加载 game 明细以取审核字段（ChannelSummary 不含这些）。
  const game = await getGameById(scope.current.id, scope.ownerId).catch(
    () => null,
  )

  const channelType = scope.current.channelType ?? "standalone"
  const isModifiable = !scope.current.isSuspended && !scope.current.isHosted

  return {
    kind: "loaded",
    bundle: {
      ownerId: scope.ownerId,
      channelId: scope.current.id,
      channelName: scope.current.name,
      channelType,
      isModifiable,
      enableInputModeration: Boolean(game?.enable_input_moderation),
      inputModerationStrategy: normalizeStrategy(
        game?.input_moderation_strategy,
      ),
      enableOutputModeration: Boolean(game?.enable_output_moderation),
      outputModerationStrategy: normalizeStrategy(
        game?.output_moderation_strategy,
      ),
      blockPlayerAiAccess: Boolean(game?.block_player_ai_access),
    },
    channels: scope.channels.map((b) => ({
      id: b.id,
      name: b.name,
      channelType: b.channelType,
    })),
  }
}
