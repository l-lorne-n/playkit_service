import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { listKeys, listProviderOptions } from "./_loaders"
import { KeysPageClient } from "./_components/keys-page-client"

export const metadata: Metadata = { title: "密钥库 · Playkit 管理控制台" }

type SearchParams = {
  q?: string
  provider?: string
  page?: string
  pageSize?: string
}

export default async function KeysPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requirePlatformRole(["administrator", "super_admin", "creator"])
  const params = await searchParams
  const search = params.q ?? ""
  const provider = params.provider ?? ""
  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.min(100, Math.max(5, Number(params.pageSize) || 20))

  const [{ rows, total }, providerOptions] = await Promise.all([
    listKeys({ search, provider, page, pageSize }),
    Promise.resolve(listProviderOptions()),
  ])

  return (
    <KeysPageClient
      rows={rows}
      total={total}
      page={page}
      pageSize={pageSize}
      search={search}
      provider={provider}
      providerOptions={providerOptions}
    />
  )
}
