import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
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
  const { userRole } = await requireRole([
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const params = await searchParams
  const tab = params.tab ?? "activated"

  const { activatedGroups, deactivatedGroups, standaloneTemplates, allTemplates, providers, keys } =
    await loadModelsPage()

  return (
    <ModelsPageClient
      activatedGroups={activatedGroups}
      deactivatedGroups={deactivatedGroups}
      standaloneTemplates={standaloneTemplates}
      allTemplates={allTemplates}
      providers={providers}
      keys={keys}
      tab={tab}
      viewerRole={userRole}
    />
  )
}
