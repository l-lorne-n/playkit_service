import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { loadModelsPage } from "./_loaders"
import { ModelsPageClient } from "./_components/models-page-client"

export const metadata: Metadata = { title: "平台模型 · Playkit 管理控制台" }

type SearchParams = {
  tab?: string
}

export default async function ModelsPage({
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
  const tab = params.tab ?? "catalog"

  const { models, providers } = await loadModelsPage()

  return (
    <ModelsPageClient
      models={models}
      providers={providers}
      tab={tab}
      viewerRole={userRole}
    />
  )
}
