import type { Metadata } from "next"
import { requireDashboardAccess } from "@/utils/require-dashboard-access"
import { getTranslations } from "next-intl/server"
import { loadWalletBundle } from "./_loaders"
import { WalletPageClient } from "./_components/wallet-page-client"
import { EmptyState } from "@playkit/console/components"

export const metadata: Metadata = { title: "My Wallet · PlayKit" }
export const dynamic = "force-dynamic"

export default async function WalletPage() {
  await requireDashboardAccess()
  const t = await getTranslations("dashboard.wallet")
  const bundle = await loadWalletBundle()
  if (!bundle) {
    return (
      <EmptyState
        title={t("loadError")}
        description={t("loadErrorDesc")}
      />
    )
  }
  return <WalletPageClient bundle={bundle} />
}
