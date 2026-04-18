import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadGiftsView } from "./_loaders"
import { GiftsPageClient } from "./_components/gifts-page-client"
import { NoBuildState } from "../_lib/no-channel"

export const metadata: Metadata = { title: "Gifts & Activities · PlayKit Studio" }
export const dynamic = "force-dynamic"

type SearchParams = { channel?: string }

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

  const { channel } = await searchParams
  const view = await loadGiftsView(channel ?? null)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return <GiftsPageClient bundle={view.bundle} />
}
