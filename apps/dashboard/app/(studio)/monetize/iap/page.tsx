import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadIapView } from "./_loaders"
import { IapPageClient } from "./_components/iap-page-client"
import { NoBuildState } from "../_lib/no-channel"

export const metadata: Metadata = { title: "IAP Products · PlayKit Studio" }
export const dynamic = "force-dynamic"

type SearchParams = { channel?: string }

export default async function IapPage({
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
  const view = await loadIapView(channel ?? null)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return <IapPageClient bundle={view.bundle} channels={view.channels} />
}
