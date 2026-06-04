import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { requirePlatformRole } from "@playkit/auth/server"
import type { Roles } from "@playkit/auth"
import {
  listAdminActions,
  listSystemEvents,
  listSystemLogs,
  loadGamesList,
} from "./_loaders"
import { LogsPageClient } from "./_components/logs-page-client"

export const metadata: Metadata = { title: "日志与审计 · Playkit 管理控制台" }

type SearchParams = {
  tab?: string
  q?: string
  page?: string
  pageSize?: string
  gameId?: string
  userId?: string
  action?: string
  adminUserId?: string
  actionType?: string
  targetType?: string
}

const SYSTEM_LOG_ROLES: Roles[] = [
  "administrator",
  "super_admin",
  "creator",
]
const ADMIN_ACTION_ROLES: Roles[] = [
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
]

export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const { userRole } = await requirePlatformRole(ADMIN_ACTION_ROLES)
  const params = await searchParams

  // maintainer 不允许查看系统请求日志
  const canViewSystem = SYSTEM_LOG_ROLES.includes(userRole)

  // 明确通过 ?tab=system 访问且无权限时直接 404（避免静默降级，同时防爆 URL）
  if (params.tab === "system" && !canViewSystem) {
    notFound()
  }

  // 默认 tab：有游戏日志权限的角色落在 system，否则 admin
  const requestedTab: "system" | "admin" | "events" =
    params.tab === "admin"
      ? "admin"
      : params.tab === "events"
        ? "events"
        : params.tab === "system"
          ? "system"
          : canViewSystem
            ? "system"
            : "admin"
  const effectiveTab: "system" | "admin" | "events" =
    requestedTab === "system" && !canViewSystem ? "admin" : requestedTab

  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.min(200, Math.max(10, Number(params.pageSize) || 50))
  const search = params.q ?? ""

  const [data, games] = await Promise.all([
    effectiveTab === "system"
      ? listSystemLogs({
          page,
          pageSize,
          gameId: params.gameId ?? "",
          userId: params.userId ?? "",
          action: params.action ?? "",
          search,
        })
      : effectiveTab === "events"
      ? listSystemEvents({
          page,
          pageSize,
          eventType: params.actionType ?? "",
          subjectUserId: params.userId ?? "",
          search,
        })
      : listAdminActions({
          page,
          pageSize,
          adminUserId: params.adminUserId ?? "",
          actionType: params.actionType ?? "",
          targetType: params.targetType ?? "",
          search,
        }),
    loadGamesList(),
  ])

  return (
    <LogsPageClient
      data={data}
      viewerRole={userRole}
      canViewSystem={canViewSystem}
      games={games}
    />
  )
}
