import "server-only"

import { resolveChannelScope } from "../monetize/_lib/resolve-channel"

export type MarketplaceView =
  | { kind: "no-channel"; channels: never[] }
  | {
      kind: "loaded"
      channelId: string
      channelName: string
      isSuspended: boolean
      isHosted: boolean
    }

export async function loadMarketplaceView(
  searchChannelId: string | null,
): Promise<MarketplaceView> {
  const scope = await resolveChannelScope(searchChannelId)

  if (!scope.current) {
    return { kind: "no-channel", channels: [] }
  }

  return {
    kind: "loaded",
    channelId: scope.current.id,
    channelName: scope.current.name,
    isSuspended: scope.current.isSuspended,
    isHosted: scope.current.isHosted,
  }
}
