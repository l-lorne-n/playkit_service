import "server-only"
import { getAllSDKVersions, SDK_CHANNELS } from "@playkit/db"
import type { SDKStatus, SDKVersionListResult, SDKVersionRow } from "./_types"

export async function listSDKVersions(params: {
  platform: string
  channel?: string
}): Promise<SDKVersionListResult> {
  const versions = await getAllSDKVersions(
    params.platform || undefined,
    params.channel || undefined,
  )

  const rows: SDKVersionRow[] = versions.map((v) => ({
    id: v.id,
    platform: v.platform,
    version: v.version,
    releaseTag: v.release_tag,
    channel: v.channel,
    downloadUrl: v.download_url,
    changelog: v.changelog,
    status: v.status as SDKStatus,
    minEngineVersion: v.min_engine_version,
    isRecommended: Boolean(v.is_recommended),
    deprecationReason: v.deprecation_reason,
    createdBy: v.created_by,
    publishedBy: v.published_by,
    publishedAt: v.published_at,
    createdAt: v.created_at,
    updatedAt: v.updated_at,
  }))

  return { rows, channels: [...SDK_CHANNELS] }
}
