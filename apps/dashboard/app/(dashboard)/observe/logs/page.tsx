import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { requireDashboardAccess } from "@/utils/require-dashboard-access"
import { canAccessLogs } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { loadLogs } from "./_loaders"
import { LogsPageClient } from "./_components/logs-page-client"
import { NoBuildState } from "../../monetize/_lib/no-channel"

export const metadata: Metadata = {
  title: "Logs · PlayKit",
}
export const dynamic = "force-dynamic"

type SearchParams = {
  channel?: string
  page?: string
  pageSize?: string
  userId?: string
  action?: string
  search?: string
}

export default async function LogsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requireDashboardAccess()

  // Logs are a platform-role surface. requireDashboardAccess now only requires a
  // signed-in user, so re-check the platform role here (canAccessLogs is
  // administrator+) and send anyone below it to the dashboard home.
  if (!(await canAccessLogs())) {
    redirect("/")
  }

  const params = await searchParams
  const { userId, ownerId, orgRole, isOrganization } = await getOwnerContext()

  const result = await loadLogs({
    userId,
    ownerId,
    orgRole,
    isOrganization,
    requestedChannelId: params.channel ?? null,
    page: Number(params.page) || 1,
    pageSize: Number(params.pageSize) || 50,
    userIdFilter: params.userId ?? "",
    actionFilter: params.action ?? "",
    search: params.search ?? "",
  })

  if (!result.channelId && result.channels.length === 0) {
    return <NoBuildState />
  }

  return <LogsPageClient result={result} />
}
