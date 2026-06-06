import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { loadAdminOverview } from "./_loaders"
import { OverviewClient } from "./_components/overview-client"

export const metadata: Metadata = {
  title: "管理概览 · Playkit 管理控制台",
}

export default async function OverviewPage() {
  const { userRole } = await requirePlatformRole([
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])
  const overview = await loadAdminOverview(userRole)
  return <OverviewClient overview={overview} />
}
