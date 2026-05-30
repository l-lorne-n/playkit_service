import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { loadSpendView, parseSpendRange } from "./_loaders"
import { SpendPageClient } from "./_components/spend-page-client"
import { NoBuildState } from "../../monetize/_lib/no-channel"

export const metadata: Metadata = { title: "Cost · PlayKit" }
export const dynamic = "force-dynamic"

type SearchParams = { channel?: string; range?: string }

export default async function SpendPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requirePlatformRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const { channel, range } = await searchParams
  const parsedRange = parseSpendRange(range)
  const view = await loadSpendView(channel ?? null, parsedRange)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return <SpendPageClient bundle={view.bundle} channels={view.channels} />
}
