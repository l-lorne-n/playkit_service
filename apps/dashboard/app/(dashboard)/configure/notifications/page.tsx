import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { loadNotificationsView } from "./_loaders"
import { NotificationsPageClient } from "./_components/notifications-page-client"
import { NoBuildState } from "../_lib/no-channel"

export const metadata: Metadata = { title: "Notifications · PlayKit" }
export const dynamic = "force-dynamic"

type SearchParams = {
  channel?: string
}

export default async function NotificationsPage({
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

  const params = await searchParams
  const view = await loadNotificationsView(params.channel ?? null)

  if (view.kind === "no-channel") {
    return <NoBuildState />
  }

  return <NotificationsPageClient bundle={view.bundle} />
}
