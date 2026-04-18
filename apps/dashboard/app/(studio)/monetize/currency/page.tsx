import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadCurrencyView } from "./_loaders"
import { CurrencyPageClient } from "./_components/currency-page-client"
import { NoBuildState } from "../_lib/no-channel"

export const metadata: Metadata = { title: "In-Game Currency · PlayKit Studio" }
export const dynamic = "force-dynamic"

type SearchParams = { channel?: string }

export default async function CurrencyPage({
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

  const { channel } = await searchParams
  const view = await loadCurrencyView(channel ?? null)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return <CurrencyPageClient bundle={view.bundle} channels={view.channels} />
}
