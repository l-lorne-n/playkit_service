// AI Studio — shared types (client + server safe).
//
// NOTE: Keep this file free of server-only imports so client components can
// import it for prop typing without triggering the server-only boundary.

export type ModelCapability = "text" | "image" | "voice" | "3d"

export type AiStudioMode = "chat" | "image" | "voice" | "3d" | "compare"

export type ModelRow = {
  /** Stable id for lists — template id. */
  id: string
  /** The user-facing model name (used in requests). */
  modelName: string
  /** Underlying model_provider_groups.id when this model is group-routed. */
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
}

export type ModelGroupRow = {
  id: string
  modelName: string
  modelType: ModelCapability
  description: string | null
  icon: string | null
  providerCount: number
  healthyCount: number
}

export type PlatformDefaultMap = {
  /** virtualName => templateName */
  [virtualName: string]: string
}

export type MyDefaultMap = {
  /** (build_id, capability) pair represented as `${channelId}:${capability}`. */
  [key: `${string}:${ModelCapability}`]: {
    modelName: string
    modelGroupId: string
  }
}

export type ChannelSummary = {
  id: string
  name: string
}

export type StudioBootstrap = {
  viewerUserId: string
  viewerRole: string
  channels: ChannelSummary[]
  /** Current Channel scope resolved from query param or cookie.  null = no Channel selected. */
  currentChannelId: string | null
  models: ModelRow[]
  platformDefaults: PlatformDefaultMap
  myDefaults: MyDefaultMap
  favorites: string[]
  /** Initial query-param derived state. */
  initialModel: string | null
  initialMode: AiStudioMode
}

export type StudioState = {
  mode: AiStudioMode
  selectedModel: string | null
  /** For compare mode: ordered list of model names, max 3. */
  compareModels: string[]
  capabilityFilter: ModelCapability[]
  search: string
}

export const ALL_CAPABILITIES: ModelCapability[] = ["text", "image", "voice", "3d"]
export const MAX_COMPARE_MODELS = 3
