import "server-only"

import { resolveBuildScope } from "../_lib/resolve-build"
import type { BillingModeView } from "./_types"

export async function loadBillingModeView(
  searchBuildId: string | null,
): Promise<BillingModeView> {
  const scope = await resolveBuildScope(searchBuildId)

  if (!scope.current) {
    return { kind: "no-build", builds: [] }
  }

  const channelType = scope.current.channelType ?? "standalone"
  const isStandalone = channelType === "standalone"
  const isModifiable = !scope.current.isSuspended && !scope.current.isHosted

  return {
    kind: "loaded",
    bundle: {
      ownerId: scope.ownerId,
      buildId: scope.current.id,
      buildName: scope.current.name,
      channelType,
      isStandalone,
      isModifiable,
      billingTo: scope.current.billingTo,
      billingMode: scope.current.billingMode,
    },
    builds: scope.builds.map((b) => ({
      id: b.id,
      name: b.name,
      channelType: b.channelType,
    })),
  }
}
