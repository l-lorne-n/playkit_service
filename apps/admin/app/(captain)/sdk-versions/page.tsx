import type { Metadata } from "next"
import { requirePlatformRole } from "@playkit/auth/server"
import { listSDKVersions } from "./_loaders"
import { SDKVersionsPageClient } from "./_components/sdk-versions-page-client"

export const metadata: Metadata = { title: "SDK 版本 · Playkit 管理控制台" }

type SearchParams = {
  platform?: string
  channel?: string
}

export default async function SDKVersionsPage({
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
  const platform = params.platform || "javascript"
  const channel = params.channel ?? ""

  const { rows, channels } = await listSDKVersions({ platform, channel })

  return (
    <SDKVersionsPageClient
      rows={rows}
      channels={channels}
      platform={platform}
      channel={channel}
      viewerRole={userRole}
    />
  )
}
