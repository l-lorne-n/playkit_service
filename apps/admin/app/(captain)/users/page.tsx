import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { listUsers } from "./_loaders"
import { UsersPageClient } from "./_components/users-page-client"

export const metadata: Metadata = { title: "用户管理 · Playkit 管理控制台" }

type SearchParams = {
  q?: string
  page?: string
  pageSize?: string
  role?: string
}

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const { userRole } = await requirePlatformRole([
    "administrator",
    "super_admin",
    "creator",
  ])
  const params = await searchParams
  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.min(100, Math.max(5, Number(params.pageSize) || 20))
  const search = params.q ?? ""
  const role = params.role ?? "all"

  const { rows, total } = await listUsers(userRole, {
    page,
    pageSize,
    search,
    role,
  })

  return (
    <UsersPageClient
      rows={rows}
      total={total}
      page={page}
      pageSize={pageSize}
      search={search}
      role={role}
      viewerRole={userRole}
    />
  )
}
