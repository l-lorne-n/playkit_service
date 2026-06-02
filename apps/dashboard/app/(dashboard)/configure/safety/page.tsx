import type { Metadata } from "next"
import { requireDashboardAccess } from "@/utils/require-dashboard-access"
import { loadSafetyView } from "./_loaders"
import { SafetyPageClient } from "./_components/safety-page-client"
import { NoBuildState } from "../_lib/no-channel"

export const metadata: Metadata = {
  title: "Content Safety · PlayKit",
}
export const dynamic = "force-dynamic"

type SearchParams = { channel?: string }

export default async function SafetyPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requireDashboardAccess()

  const { channel } = await searchParams
  const view = await loadSafetyView(channel ?? null)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return <SafetyPageClient bundle={view.bundle} channels={view.channels} />
}
