import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { loadActivityView, parseRange } from "./_loaders"
import { ActivityPageClient } from "./_components/activity-page-client"
import { NoBuildState } from "../../monetize/_lib/no-channel"

export const metadata: Metadata = { title: "Activity · PlayKit" }
export const dynamic = "force-dynamic"

type SearchParams = { channel?: string; range?: string }

export default async function ActivityPage({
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
  const parsedRange = parseRange(range)
  const view = await loadActivityView(channel ?? null, parsedRange)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return <ActivityPageClient bundle={view.bundle} channels={view.channels} />
}
