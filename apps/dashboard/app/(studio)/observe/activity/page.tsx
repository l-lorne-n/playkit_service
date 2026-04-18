import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadActivityView, parseRange } from "./_loaders"
import { ActivityPageClient } from "./_components/activity-page-client"
import { NoBuildState } from "../../monetize/_lib/no-build"

export const metadata: Metadata = { title: "Activity · PlayKit Studio" }
export const dynamic = "force-dynamic"

type SearchParams = { build?: string; range?: string }

export default async function ActivityPage({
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

  const { build, range } = await searchParams
  const parsedRange = parseRange(range)
  const view = await loadActivityView(build ?? null, parsedRange)

  if (view.kind === "no-build") {
    return <NoBuildState />
  }

  return <ActivityPageClient bundle={view.bundle} builds={view.builds} />
}
