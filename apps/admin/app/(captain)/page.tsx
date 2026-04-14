import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { AdminStatsOverview } from "@/components/admin-stats-overview"

export const metadata: Metadata = {
  title: "管理概览 · Playkit 管理控制台",
}

export default async function OverviewPage() {
  const { userRole } = await requireRole([
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])
  return <AdminStatsOverview userRole={userRole} />
}
