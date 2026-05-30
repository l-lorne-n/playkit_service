import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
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
  await requirePlatformRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const params = await searchParams
  const { userId, ownerId } = await getOwnerContext()

  const result = await loadLogs({
    userId,
    ownerId,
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
