import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { AdminStatsOverview } from "@/components/admin-stats-overview"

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
  return <AdminStatsOverview userRole={userRole} />
}
