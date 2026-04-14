import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { loadDefaultModelsPage } from "./_loaders"
import { DefaultModelsPageClient } from "./_components/default-models-page-client"

export const metadata: Metadata = { title: "默认模型 · Playkit 管理控制台" }

export default async function DefaultModelsPage() {
  await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const { rows, templates } = await loadDefaultModelsPage()

  return <DefaultModelsPageClient rows={rows} templates={templates} />
}
