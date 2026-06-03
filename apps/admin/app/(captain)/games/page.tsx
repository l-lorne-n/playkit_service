import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { listGames, type GameStatusFilter } from "./_loaders"
import { GamesPageClient } from "./_components/games-page-client"

export const metadata: Metadata = { title: "游戏管理 · Playkit 管理控制台" }

type SearchParams = {
  q?: string
  page?: string
  pageSize?: string
  status?: string
}

const STATUS_VALUES: GameStatusFilter[] = ["all", "active", "suspended", "hosted"]

export default async function GamesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const { userRole } = await requirePlatformRole([
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])
  const params = await searchParams
  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.min(100, Math.max(5, Number(params.pageSize) || 20))
  const search = params.q ?? ""
  const status: GameStatusFilter = STATUS_VALUES.includes(
    params.status as GameStatusFilter,
  )
    ? (params.status as GameStatusFilter)
    : "all"

  const { rows, total } = await listGames({ page, pageSize, search, status })

  return (
    <GamesPageClient
      rows={rows}
      total={total}
      page={page}
      pageSize={pageSize}
      search={search}
      status={status}
      viewerRole={userRole}
    />
  )
}
