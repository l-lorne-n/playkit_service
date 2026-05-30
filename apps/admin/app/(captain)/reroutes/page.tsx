import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { listReroutes } from "./_loaders"
import { ReroutesPageClient } from "./_components/reroutes-page-client"

export const metadata: Metadata = { title: "模型重路由 · Playkit 管理控制台" }

export default async function ReroutesPage() {
  const { userRole } = await requirePlatformRole([
    "administrator",
    "super_admin",
    "creator",
  ])

  const { rows, stats, availableModels } = await listReroutes()

  return (
    <ReroutesPageClient
      rows={rows}
      stats={stats}
      availableModels={availableModels}
      viewerRole={userRole}
    />
  )
}
