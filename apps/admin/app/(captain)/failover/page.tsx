import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { loadFailoverDashboard } from "./_loaders"
import { FailoverPageClient } from "./_components/failover-page-client"

export const metadata: Metadata = { title: "熔断与降级 · Playkit 管理控制台" }

type SearchParams = {
  statsRange?: string
}

export default async function FailoverPage({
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
  const dashboard = await loadFailoverDashboard({
    statsRange: params.statsRange,
  })

  return <FailoverPageClient dashboard={dashboard} viewerRole={userRole} />
}
