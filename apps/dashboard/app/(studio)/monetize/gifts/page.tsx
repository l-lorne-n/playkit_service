import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadGiftsView } from "./_loaders"
import { GiftsPageClient } from "./_components/gifts-page-client"
import { NoBuildState } from "../_lib/no-build"

export const metadata: Metadata = { title: "Gifts & Activities · PlayKit Studio" }
export const dynamic = "force-dynamic"

type SearchParams = { build?: string }

export default async function GiftsPage({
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
  const view = await loadGiftsView(build ?? null)

  if (view.kind === "no-build") {
    return <NoBuildState />
  }

  return <GiftsPageClient bundle={view.bundle} />
}
