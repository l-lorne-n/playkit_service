import type { Metadata } from "next"
import { requireDashboardAccess } from "@/utils/require-dashboard-access"
import { loadIncentivesView } from "./_loaders"
import { IncentivesPageClient } from "./_components/incentives-page-client"
import { NoBuildState } from "../_lib/no-channel"

export const metadata: Metadata = { title: "Operations & Incentives · PlayKit" }
export const dynamic = "force-dynamic"

type SearchParams = { channel?: string }

export default async function IncentivesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requireDashboardAccess()

  const { channel } = await searchParams
  const view = await loadIncentivesView(channel ?? null)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return <IncentivesPageClient bundle={view.bundle} channels={view.channels} />
}
