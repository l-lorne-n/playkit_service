import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadBillingModeView } from "./_loaders"
import { ModePageClient } from "./_components/mode-page-client"
import { NoBuildState } from "../_lib/no-build"

export const metadata: Metadata = { title: "Billing Mode · PlayKit Studio" }
export const dynamic = "force-dynamic"

type SearchParams = { build?: string }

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

  const { build } = await searchParams
  const view = await loadBillingModeView(build ?? null)

  if (view.kind === "no-build") {
    return <NoBuildState />
  }

  return <ModePageClient bundle={view.bundle} builds={view.builds} />
}
