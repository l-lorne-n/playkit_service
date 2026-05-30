import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { listGames } from "./_loaders"
import { GamesPageClient } from "./_components/games-page-client"

export const metadata: Metadata = { title: "游戏管理 · Playkit 管理控制台" }

type SearchParams = { q?: string; page?: string; pageSize?: string }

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

  const { rows, total } = await listGames({ page, pageSize, search })

  return (
    <GamesPageClient
      rows={rows}
      total={total}
      page={page}
      pageSize={pageSize}
      search={search}
      viewerRole={userRole}
    />
  )
}
