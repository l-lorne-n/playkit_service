import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { listOrganizations } from "./_loaders"
import { OrganizationsPageClient } from "./_components/organizations-page-client"

export const metadata: Metadata = { title: "组织管理 · Playkit 管理控制台" }

type SearchParams = {
  q?: string
  page?: string
  pageSize?: string
  org?: string
}

export default async function OrganizationsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requirePlatformRole(["administrator", "super_admin", "creator"])
  const params = await searchParams
  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.min(100, Math.max(5, Number(params.pageSize) || 20))
  const search = params.q ?? ""

  const { rows, total } = await listOrganizations({ page, pageSize, search })

  return (
    <OrganizationsPageClient
      rows={rows}
      total={total}
      page={page}
      pageSize={pageSize}
      search={search}
      initialOrgId={params.org ?? null}
    />
  )
}
