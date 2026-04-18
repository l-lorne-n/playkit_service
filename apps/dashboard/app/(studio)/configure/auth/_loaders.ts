import "server-only"

import {
  getGameById,
  getGameTokens,
  type Token,
} from "@playkit/db"
import { resolveBuildScope } from "../_lib/resolve-build"
import type { AuthView, DeveloperTokenRow } from "./_types"

/** 同 API route `/api/games/[gameId]/tokens` 的上限。 */
const GAME_TOKEN_LIMIT = 5

function toRow(t: Token): DeveloperTokenRow {
  return {
    id: t.id,
    name: t.name,
    createdAt: t.created_at,
    lastUsedAt: t.last_used_at,
    expiresAt: t.expires_at,
    availableBalanceUsd: t.available_balance_usd,
  }
}

export async function loadAuthView(
  searchBuildId: string | null,
): Promise<AuthView> {
  const scope = await resolveBuildScope(searchBuildId)

  if (!scope.current) {
    return { kind: "no-build", builds: [] }
  }

  const game = await getGameById(scope.current.id, scope.ownerId).catch(
    () => null,
  )

  const allTokens = await getGameTokens(scope.current.id).catch(() => [])
  const activeDevTokens = allTokens.filter(
    (t) => t.token_type === "developer" && t.is_active,
  )

  const channelType = scope.current.channelType ?? "standalone"
  const isSteamChannel = channelType.startsWith("steam_")
  const isModifiable = !scope.current.isSuspended && !scope.current.isHosted

  // games 表里 game_short_name 不在 Game 类型上；从完整 SELECT 结果里读。
  const shortName =
    (game as unknown as { game_short_name?: string | null } | null)
      ?.game_short_name ?? null

  return {
    kind: "loaded",
    bundle: {
      ownerId: scope.ownerId,
      buildId: scope.current.id,
      buildName: scope.current.name,
      channelType,
      isModifiable,
      basics: {
        name: scope.current.name,
        shortName,
        description: game?.description ?? null,
        channelType,
      },
      tokens: activeDevTokens.map(toRow),
      steam: {
        isSteamChannel,
        enabled: Boolean(game?.enable_steam_auth) || isSteamChannel,
        appId: game?.steam_app_id ?? null,
        hasApiKey: Boolean(game?.steam_web_api_key),
      },
      canCreateToken: isModifiable && activeDevTokens.length < GAME_TOKEN_LIMIT,
      tokenLimit: GAME_TOKEN_LIMIT,
    },
    builds: scope.builds.map((b) => ({
      id: b.id,
      name: b.name,
      channelType: b.channelType,
    })),
  }
}
