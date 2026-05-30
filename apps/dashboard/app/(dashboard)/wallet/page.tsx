import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { getTranslations } from "next-intl/server"
import { loadWalletBundle } from "./_loaders"
import { WalletPageClient } from "./_components/wallet-page-client"
import { EmptyState } from "@playkit/console/components"

export const metadata: Metadata = { title: "My Wallet · PlayKit" }
export const dynamic = "force-dynamic"

export default async function WalletPage() {
  await requirePlatformRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])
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
