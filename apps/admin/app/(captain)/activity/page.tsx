import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadActivityBundle } from "./_loaders"
import { ActivityPageClient } from "./_components/activity-page-client"

export const metadata: Metadata = { title: "活动运营 · Playkit 管理控制台" }

export default async function ActivityPage() {
  // 读取权限：最宽的 gift-codes API 允许 maintainer，开发者礼品和充值活动要求 administrator。
  // 为了复用同一个页面视图，采用最宽读取要求（maintainer 及以上），具体 action 内部再按权限收紧。
  await requireRole([
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const bundle = await loadActivityBundle()

  return <ActivityPageClient bundle={bundle} />
}
