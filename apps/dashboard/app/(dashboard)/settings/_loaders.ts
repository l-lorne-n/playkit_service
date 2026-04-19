import "server-only"

import { getGameById } from "@playkit/db"
import { resolveChannelScope } from "../monetize/_lib/resolve-channel"
import type { SettingsBundle } from "./_types"

export type SettingsView =
  | { kind: "no-channel"; channels: never[] }
  | {
      kind: "loaded"
      bundle: SettingsBundle
      channels: { id: string; name: string; channelType: string | null }[]
    }

export async function loadSettingsView(
  searchChannelId: string | null,
): Promise<SettingsView> {
  const scope = await resolveChannelScope(searchChannelId)

  if (!scope.current) {
    return { kind: "no-channel", channels: [] }
  }

  const game = await getGameById(scope.current.id, scope.ownerId).catch(
    () => null,
  )

  return {
    kind: "loaded",
    bundle: {
      ownerId: scope.ownerId,
      channelId: scope.current.id,
      channelName: scope.current.name,
      gameId: scope.current.id,
      gameName: game?.name ?? scope.current.name,
      description: game?.description ?? null,
      createdAt: game?.created_at ?? scope.current.createdAt,
      isSuspended: scope.current.isSuspended,
      isHosted: scope.current.isHosted,
    },
    channels: scope.channels.map((b) => ({
      id: b.id,
      name: b.name,
      channelType: b.channelType,
    })),
  }
}
