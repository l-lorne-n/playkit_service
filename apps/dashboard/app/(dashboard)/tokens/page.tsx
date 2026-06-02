import type { Metadata } from "next"
import { requireDashboardAccess } from "@/utils/require-dashboard-access"
import { loadTokensBundle } from "./_loaders"
import { TokensPageClient } from "./_components/tokens-page-client"

export const metadata: Metadata = { title: "API Tokens · PlayKit" }
export const dynamic = "force-dynamic"

export default async function TokensPage() {
  await requireDashboardAccess()

  const bundle = await loadTokensBundle()
  return <TokensPageClient bundle={bundle} />
}
