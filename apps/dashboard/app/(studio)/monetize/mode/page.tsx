import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadBillingModeView } from "./_loaders"
import { ModePageClient } from "./_components/mode-page-client"
import { NoBuildState } from "../_lib/no-channel"

export const metadata: Metadata = { title: "Billing Mode · PlayKit Studio" }
export const dynamic = "force-dynamic"

type SearchParams = { channel?: string }

export default async function BillingModePage({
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
  const view = await loadBillingModeView(channel ?? null)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return <ModePageClient bundle={view.bundle} channels={view.channels} />
}
