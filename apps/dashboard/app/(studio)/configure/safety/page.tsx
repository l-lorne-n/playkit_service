import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadSafetyView } from "./_loaders"
import { SafetyPageClient } from "./_components/safety-page-client"
import { NoBuildState } from "../_lib/no-build"

export const metadata: Metadata = {
  title: "Content Safety · PlayKit Studio",
}
export const dynamic = "force-dynamic"

type SearchParams = { build?: string }

export default async function SafetyPage({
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
  const view = await loadSafetyView(build ?? null)

  if (view.kind === "no-build") {
    return <NoBuildState />
  }

  return <SafetyPageClient bundle={view.bundle} builds={view.builds} />
}
