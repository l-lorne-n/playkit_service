import "server-only"

import { resolveChannelScope } from "../_lib/resolve-channel"
import type { BillingModeView } from "./_types"

export async function loadBillingModeView(
  searchChannelId: string | null,
): Promise<BillingModeView> {
  const scope = await resolveChannelScope(searchChannelId)

  if (!scope.current) {
    return { kind: "no-channel", channels: [] }
  }

  const channelType = scope.current.channelType ?? "standalone"
  const isStandalone = channelType === "standalone"
  const isModifiable = !scope.current.isSuspended && !scope.current.isHosted

  return {
    kind: "loaded",
    bundle: {
      ownerId: scope.ownerId,
      channelId: scope.current.id,
      channelName: scope.current.name,
      channelType,
      isStandalone,
      isModifiable,
      billingTo: scope.current.billingTo,
      billingMode: scope.current.billingMode,
      blockPlayerAiAccess: scope.current.blockPlayerAiAccess,
    },
    channels: scope.channels.map((b) => ({
      id: b.id,
      name: b.name,
      channelType: b.channelType,
    })),
  }
}
