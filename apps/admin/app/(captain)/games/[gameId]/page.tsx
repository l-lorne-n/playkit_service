import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { requirePlatformRole } from "@playkit/auth/server"
import { loadGameDetail } from "./_loaders"
import { GameDetailClient } from "./_components/game-detail-client"

export const metadata: Metadata = { title: "游戏详情 · Playkit 管理控制台" }

export default async function GameDetailPage({
  params,
}: {
  params: Promise<{ gameId: string }>
}) {
  await requirePlatformRole([
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])
  const { gameId } = await params
  const data = await loadGameDetail(gameId)
  if (!data) notFound()

  return <GameDetailClient data={data} />
}
