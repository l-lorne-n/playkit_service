import "server-only"

import { resolveBuildScope } from "../_lib/resolve-build"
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
  searchBuildId: string | null,
): Promise<SafetyView> {
  const scope = await resolveBuildScope(searchBuildId)

  if (!scope.current) {
    return { kind: "no-build", builds: [] }
  }

  // 加载 game 明细以取审核字段（BuildSummary 不含这些）。
  const game = await getGameById(scope.current.id, scope.ownerId).catch(
    () => null,
  )

  const channelType = scope.current.channelType ?? "standalone"
  const isModifiable = !scope.current.isSuspended && !scope.current.isHosted

  return {
    kind: "loaded",
    bundle: {
      ownerId: scope.ownerId,
      buildId: scope.current.id,
      buildName: scope.current.name,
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
    builds: scope.builds.map((b) => ({
      id: b.id,
      name: b.name,
      channelType: b.channelType,
    })),
  }
}
