import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadWalletBundle } from "./_loaders"
import { WalletPageClient } from "./_components/wallet-page-client"
import { EmptyState } from "@playkit/console/components"

export const metadata: Metadata = { title: "My Wallet · PlayKit Studio" }
export const dynamic = "force-dynamic"

export default async function WalletPage() {
  await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])
  const bundle = await loadWalletBundle()
  if (!bundle) {
    return (
      <EmptyState
        title="Unable to load wallet"
        description="Please try again later or contact support."
      />
    )
  }
  return <WalletPageClient bundle={bundle} />
}
