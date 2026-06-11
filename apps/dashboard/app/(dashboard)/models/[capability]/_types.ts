// AI Studio — shared types (client + server safe).
//
// NOTE: Keep this file free of server-only imports so client components can
// import it for prop typing without triggering the server-only boundary.

export type ModelCapability = "text" | "image" | "stt" | "tts" | "3d"

export type ModelRow = {
  /** Stable id for lists — template id. */
  id: string
  /** The user-facing model name (used in requests). */
  modelName: string
  /** Catalog group id (uuidv5(modelName)) when this model is group-routed. */
  modelGroupId: string | null
  /** Underlying provider key (openai / google / ...). */
  provider: string
  modelType: ModelCapability
  description: string | null
  series: string | null
  icon: string | null
  /** Speed 1-5, nullable. */
  speed: number | null
  isRecommended: boolean
  billingEnabled: boolean
  billingMode: string | null
  /** USD cost fields; 0 when unknown. */
  usdCostPerCall: number
  inputCostUsdPerMtok: number
  outputCostUsdPerMtok: number
  /** Capability flags. */
  contextWindow: number | null
  maxOutputTokens: number | null
  supportsReasoning: boolean
  supportsToolCall: boolean
  supportsStructuredOutput: boolean
  supportsImageInput: boolean
  maxInputImages: number | null
  /** TTS subtitle capability. */
  supportsSubtitle: boolean
  supportsSubtitleGranularity: string[] | null
  /** Virtual default alias (e.g. "default-chat") routed to a real model. */
  isDefault: boolean
  /** Concrete model the default routes to; null for non-default rows. */
  defaultTarget: string | null
}

export type PlatformDefaultMap = {
  /** virtualName => templateName */
  [virtualName: string]: string
}

export type ChannelSummary = {
  id: string
  name: string
}

export type StudioBootstrap = {
  viewerUserId: string
  viewerRole: string
  channels: ChannelSummary[]
  /** Current Title scope resolved from query param. */
  currentTitleId: string
  /** Current Channel scope resolved from query param. */
  currentChannelId: string
  models: ModelRow[]
  platformDefaults: PlatformDefaultMap
  favorites: string[]
  /** Initial query-param derived state. */
  initialModel: string | null
  initialCapability: ModelCapability
}

export const ALL_CAPABILITIES: ModelCapability[] = ["text", "image", "stt", "tts", "3d"]

export const CAPABILITY_LABELS: Record<ModelCapability, string> = {
  text: "文本模型",
  image: "图像模型",
  stt: "语音转文字",
  tts: "文字转语音",
  "3d": "3D 模型",
}
