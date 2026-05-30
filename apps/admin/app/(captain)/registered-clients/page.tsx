import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { listRegisteredClients } from "./_loaders"
import { RegisteredClientsPageClient } from "./_components/registered-clients-page-client"

export const metadata: Metadata = { title: "注册客户端 · Playkit 管理控制台" }

type SearchParams = {
  q?: string
}

export default async function RegisteredClientsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requirePlatformRole(["administrator", "super_admin", "creator"])
  const params = await searchParams
  const search = params.q ?? ""

  const { rows, total } = await listRegisteredClients({ search })

  return (
    <RegisteredClientsPageClient rows={rows} total={total} search={search} />
  )
}
