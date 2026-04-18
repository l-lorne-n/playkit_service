import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadIncentivesView } from "./_loaders"
import { IncentivesPageClient } from "./_components/incentives-page-client"
import { NoBuildState } from "../_lib/no-channel"

export const metadata: Metadata = { title: "Operations & Incentives · PlayKit Studio" }
export const dynamic = "force-dynamic"

type SearchParams = { channel?: string }

export default async function IncentivesPage({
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
  const view = await loadIncentivesView(channel ?? null)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return <IncentivesPageClient bundle={view.bundle} channels={view.channels} />
}
