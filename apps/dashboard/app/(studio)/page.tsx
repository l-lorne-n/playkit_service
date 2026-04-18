import type { Metadata } from "next"
import { loadOverview } from "./_loaders"
import { OverviewPageClient } from "./_components/overview-page-client"
import { NoBuildState } from "./monetize/_lib/no-channel"

export const metadata: Metadata = { title: "Overview · PlayKit Studio" }

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ channel?: string }>
}) {
  const params = await searchParams
  const view = await loadOverview(params.channel ?? null)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return <OverviewPageClient bundle={view.bundle} />
}
