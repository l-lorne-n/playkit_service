import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadTokensBundle } from "./_loaders"
import { TokensPageClient } from "./_components/tokens-page-client"

export const metadata: Metadata = { title: "API Tokens · PlayKit" }
export const dynamic = "force-dynamic"

export default async function TokensPage() {
  await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const bundle = await loadTokensBundle()
  return <TokensPageClient bundle={bundle} />
}
