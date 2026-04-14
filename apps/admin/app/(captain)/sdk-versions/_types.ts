export type SDKStatus = "draft" | "published" | "deprecated"
export type SDKPlatform = "javascript" | "unity" | "godot" | "unreal"

export type SDKVersionRow = {
  id: string
  platform: string
  version: string
  releaseTag: string
  channel: string
  downloadUrl: string | null
  changelog: string | null
  status: SDKStatus
  minEngineVersion: string | null
  isRecommended: boolean
  deprecationReason: string | null
  createdBy: string
  publishedBy: string | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export type SDKVersionListResult = {
  rows: SDKVersionRow[]
  channels: string[]
}

export const SDK_PLATFORMS: Array<{ id: SDKPlatform; name: string; icon: string }> = [
  { id: "javascript", name: "JavaScript", icon: "/JS_Logo.svg" },
  { id: "unity", name: "Unity", icon: "/Unity_logo.svg" },
  { id: "godot", name: "Godot", icon: "/Godot_icon.svg" },
  { id: "unreal", name: "Unreal Engine", icon: "/UE-Icon-2023-Black.svg" },
]

export const SDK_CHANNEL_META: Record<
  string,
  { label: string; description: string; color: string }
> = {
  stable: { label: "Stable", description: "稳定版", color: "bg-green-500" },
  beta: { label: "Beta", description: "公测版", color: "bg-blue-500" },
  canary: { label: "Canary", description: "开发版", color: "bg-orange-500" },
}

export const SDK_STATUS_LABEL: Record<SDKStatus, string> = {
  draft: "草稿",
  published: "已发布",
  deprecated: "已弃用",
}
