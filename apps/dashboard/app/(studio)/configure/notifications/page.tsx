import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadNotificationsView } from "./_loaders"
import { NotificationsPageClient } from "./_components/notifications-page-client"
import { NoBuildState } from "../_lib/no-build"

export const metadata: Metadata = { title: "Notifications · PlayKit Studio" }
export const dynamic = "force-dynamic"

type SearchParams = {
  build?: string
}

export default async function NotificationsPage({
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

  const params = await searchParams
  const view = await loadNotificationsView(params.build ?? null)

  if (view.kind === "no-build") {
    return <NoBuildState />
  }

  return <NotificationsPageClient bundle={view.bundle} />
}
