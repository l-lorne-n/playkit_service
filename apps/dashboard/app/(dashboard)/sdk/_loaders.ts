import "server-only"

import { auth } from "@clerk/nextjs/server"
import {
  getPublishedVersionsByPlatform,
  getLatestPublishedVersion,
  type SDKVersion,
} from "@playkit/db"
import type { SdkBundle, SdkVersionRow } from "./_types"

const PLATFORMS = ["javascript", "unity", "godot", "unreal"] as const

function toRow(v: SDKVersion): SdkVersionRow {
  return {
    id: v.id,
    platform: v.platform,
    version: v.version,
    releaseTag: v.release_tag,
    channel: v.channel,
    downloadUrl: v.download_url,
    changelog: v.changelog,
    status: v.status as "published" | "deprecated",
    minEngineVersion: v.min_engine_version,
    isRecommended: v.is_recommended,
    deprecationReason: v.deprecation_reason,
    publishedAt: v.published_at,
  }
}

/**
 * Load published SDK versions for all platforms.
 * Returns null when the user is not authenticated.
 */
export async function loadSdkBundle(): Promise<SdkBundle | null> {
  const { userId } = await auth()
  if (!userId) return null

  const results = await Promise.all(
    PLATFORMS.map(async (platform) => {
      const [versions, latest] = await Promise.all([
        getPublishedVersionsByPlatform(platform, undefined, true).catch(
          () => [] as SDKVersion[],
        ),
        getLatestPublishedVersion(platform).catch(() => null),
      ])
      return {
        platform,
        latest: latest ? toRow(latest) : null,
        versions: versions.map(toRow),
      }
    }),
  )

  const bundle: SdkBundle = {}
  for (const r of results) {
    bundle[r.platform] = { latest: r.latest, versions: r.versions }
  }
  return bundle
}
