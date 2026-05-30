import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { listNotifications, loadNotificationDropdowns } from "./_loaders"
import { NotificationsPageClient } from "./_components/notifications-page-client"

export const metadata: Metadata = { title: "系统通知 · Playkit 管理控制台" }

type SearchParams = { page?: string; pageSize?: string }

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requirePlatformRole(["administrator", "super_admin", "creator"])
  const params = await searchParams
  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.min(100, Math.max(5, Number(params.pageSize) || 20))

  const [{ rows, total }, { games, models }] = await Promise.all([
    listNotifications({ page, pageSize }),
    loadNotificationDropdowns(),
  ])

  return (
    <NotificationsPageClient
      rows={rows}
      total={total}
      page={page}
      pageSize={pageSize}
      games={games}
      models={models}
    />
  )
}
