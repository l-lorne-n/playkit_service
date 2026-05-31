import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { listProviderOptions, listProviders } from "./_loaders"
import { KeysPageClient } from "./_components/keys-page-client"

export const metadata: Metadata = { title: "密钥库 · Playkit 管理控制台" }

type SearchParams = {
  q?: string
}

export default async function KeysPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requirePlatformRole(["administrator", "super_admin", "creator"])
  const params = await searchParams
  const search = params.q ?? ""

  const { rows, total } = await listProviders({ search })
  const providerOptions = listProviderOptions()

  return (
    <KeysPageClient
      rows={rows}
      total={total}
      search={search}
      providerOptions={providerOptions}
    />
  )
}
