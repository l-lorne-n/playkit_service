import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { loadActivityBundle } from "./_loaders"
import { ActivityPageClient } from "./_components/activity-page-client"

export const metadata: Metadata = { title: "活动运营 · Playkit 管理控制台" }

type SearchParams = {
  tab?: string
}

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  // 读取权限：最宽的 gift-codes API 允许 maintainer，开发者礼品和充值活动要求 administrator。
  // 为了复用同一个页面视图，采用最宽读取要求（maintainer 及以上），具体 action 内部再按权限收紧。
  await requirePlatformRole([
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const params = await searchParams
  const tab = params.tab ?? "player-gifts"

  const bundle = await loadActivityBundle()

  return <ActivityPageClient bundle={bundle} tab={tab} />
}
