/**
 * SDK Download page — shared types.
 *
 * Safe to import from both client and server code (no server-only imports).
 */

export type SdkVersionRow = {
  id: string
  platform: string
  version: string
  releaseTag: string
  channel: string
  downloadUrl: string | null
  changelog: string | null
  status: "published" | "deprecated"
  minEngineVersion: string | null
  isRecommended: boolean
  deprecationReason: string | null
  publishedAt: string | null
}

export type PlatformBundle = {
  latest: SdkVersionRow | null
  versions: SdkVersionRow[]
}

export type SdkBundle = Record<string, PlatformBundle>
