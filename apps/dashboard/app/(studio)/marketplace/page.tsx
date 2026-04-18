import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadMarketplaceView } from "./_loaders"
import { MarketplacePageClient } from "./_components/marketplace-page-client"
import { NoBuildState } from "../monetize/_lib/no-channel"

export const metadata: Metadata = { title: "Marketplace · PlayKit Studio" }
export const dynamic = "force-dynamic"

type SearchParams = { channel?: string }

export default async function MarketplacePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const params = await searchParams
  const channelId = params.channel ?? null
  const view = await loadMarketplaceView(channelId)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return (
    <MarketplacePageClient
      gameId={view.channelId}
      gameName={view.channelName}
      isSuspended={view.isSuspended}
      isHosted={view.isHosted}
    />
  )
}
