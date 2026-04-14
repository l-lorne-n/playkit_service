import type { Metadata } from "next"
import { requireRole } from "@playkit/auth/server"
import { listKeys, listProviderOptions } from "./_loaders"
import { KeysPageClient } from "./_components/keys-page-client"

export const metadata: Metadata = { title: "密钥库 · Playkit 管理控制台" }

type SearchParams = {
  q?: string
  provider?: string
}

export default async function KeysPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  await requireRole(["administrator", "super_admin", "creator"])
  const params = await searchParams
  const search = params.q ?? ""
  const provider = params.provider ?? ""

  const [{ rows, total }, providerOptions] = await Promise.all([
    listKeys({ search, provider }),
    Promise.resolve(listProviderOptions()),
  ])

  return (
    <KeysPageClient
      rows={rows}
      total={total}
      search={search}
      provider={provider}
      providerOptions={providerOptions}
    />
  )
}
