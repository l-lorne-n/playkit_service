import "server-only"

import { getIapProducts, type IapProduct } from "@playkit/db"
import { resolveChannelScope } from "../_lib/resolve-channel"
import type { IapRow, IapView } from "./_types"

function toRow(p: IapProduct): IapRow {
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    description: p.description,
    priceUsd: p.price_usd,
    rechargeRate: p.recharge_rate,
    creditsAmount: p.credits_amount,
    displayAmount: p.display_amount,
    platformProductId: p.platform_product_id,
    isActive: p.is_active,
    sortOrder: p.sort_order,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  }
}

export async function loadIapView(
  searchChannelId: string | null,
): Promise<IapView> {
  const scope = await resolveChannelScope(searchChannelId)

  if (!scope.current) {
    return { kind: "no-channel", channels: [] }
  }

  const channelType = scope.current.channelType ?? "standalone"
  const isStandalone = channelType === "standalone"
  const isModifiable = !scope.current.isSuspended && !scope.current.isHosted

  const products = await getIapProducts(scope.current.id).catch(() => [])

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
      billingTo: scope.current.billingTo,
      products: products.map(toRow),
    },
    channels: scope.channels.map((b) => ({
      id: b.id,
      name: b.name,
      channelType: b.channelType,
    })),
  }
}
