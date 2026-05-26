import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadMarketplaceView } from "./_loaders"
import { MarketplaceGrid } from "./_components/marketplace-grid"

export const metadata: Metadata = { title: "Marketplace · PlayKit" }
export const dynamic = "force-dynamic"

export default async function MarketplacePage() {
  await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const view = await loadMarketplaceView()

  return (
    <MarketplaceGrid initialModels={view.models} defaults={view.defaults} />
  )
}
