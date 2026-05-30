import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { loadTokensBundle } from "./_loaders"
import { TokensPageClient } from "./_components/tokens-page-client"

export const metadata: Metadata = { title: "API Tokens · PlayKit" }
export const dynamic = "force-dynamic"

export default async function TokensPage() {
  await requirePlatformRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const bundle = await loadTokensBundle()
  return <TokensPageClient bundle={bundle} />
}
