export type ModelType = "text" | "image" | "transcription" | "3d"

export type SizeValidationMode =
  | "free"
  | "max"
  | "multiplier"
  | "enum"
  | "aspectRatio"

export type TemplateSizeValidationMode =
  | "free"
  | "multiplier"
  | "enum"
  | "aspectRatio"

export type ProviderInfoRow = {
  id: string
  provider: string
  correspondingModelName: string
  baseUrl: string
  weight: number
  isActive: boolean
  // Count of fields that differ between local template and its models.dev snapshot (0 if unanchored).
  driftCount?: number
}

export type ModelGroupRow = {
  groupId: string
  modelName: string
  modelType: ModelType
  description: string | null
  icon: string | null
  isActive: boolean
  isVisible: boolean
  enableFailover: boolean
  maxFailoverAttempts: number
  failoverDelayMs: number
  providerCount: number
  healthyCount: number
  unhealthyCount: number
  totalWeight: number
  providers: ProviderInfoRow[]
  deletedAt: string | null
  createdAt: string
  updatedAt: string
  // Input capabilities
  supportsImageInput: boolean
  maxInputImages: number | null
  supportsAudioInput: boolean
  maxInputAudios: number | null
  // Image output size validation
  sizeValidationMode: SizeValidationMode | null
  sizeValidationMaxWidth: number | null
  sizeValidationMaxHeight: number | null
  sizeValidationMultiplier: number | null
  sizeValidationEnum: string[] | null
  sizeAspectRatioMap: Record<string, string> | null
  // Unlock & pricing
  requiresUnlock: boolean
  unlockPriceUsd: string | null
  // Fallback
  fallbackTemplateId: string | null
  // Aggregate drift across all providers in this group.
  groupDriftCount?: number
}

export type TemplateRow = {
  id: string
  modelName: string
  correspondingModelName: string
  provider: string
  baseUrl: string | null
  modelType: string | null
  groupId: string | null
  isActive: boolean
  billingMode: string | null
  billingEnabled: boolean
  weight: number
  icon: string | null
  series: string | null
  keyType: "direct" | "reference" | null
  keyReference: string | null
  modelDescription: string | null
  usdCostPerCall: number
  inputCostUsdPerMtok: number
  outputCostUsdPerMtok: number
  createdAt: string | null
  updatedAt: string | null
  // models.dev spec fields
  contextWindow: number | null
  maxOutputTokens: number | null
  supportsReasoning: boolean
  supportsToolCall: boolean
  supportsStructuredOutput: boolean
  // Multimodal
  isMultimodalTextModel: boolean
  // Display
  isRecommended: boolean
  speed: number | null
  // models.dev persistent anchor (pinned by admin)
  modelsDevProviderId: string | null
  modelsDevModelId: string | null
  // Last-known upstream snapshot. Parsed from JSONB column; use _lib/drift.ts parseSnapshot for type safety at runtime.
  modelsDevSnapshot: Record<string, unknown> | null
}

export type ProviderMeta = {
  key: string
  name: string
  supportedModelTypes: readonly string[]
  baseUrl: string
  native: boolean
}

export type KeyMeta = {
  id: string
  provider: string
  keyName: string
  isActive: boolean
}

export type ProviderHealthInfo = {
  templateId: string
  failures: number
  lastFailure: number | null
  latency: number | null
  isHealthy: boolean
}

export type ModelsDevLookupResult = {
  found: boolean
  model: {
    id: string
    name: string
    family: string
    contextWindow: number | null
    maxOutputTokens: number | null
    modalities: { input: string[]; output: string[] }
    supportsReasoning: boolean
    supportsToolCall: boolean
    supportsStructuredOutput: boolean
    inputCostPerMtok: number
    outputCostPerMtok: number
  } | null
  matches: Array<{
    id: string
    name: string
    providerId: string
    providerName: string
  }>
}

export type ModelsPageData = {
  activatedGroups: ModelGroupRow[]
  deactivatedGroups: ModelGroupRow[]
  standaloneTemplates: TemplateRow[]
  allTemplates: TemplateRow[]
  providers: ProviderMeta[]
  keys: KeyMeta[]
}

export const MODEL_TYPE_LABEL: Record<ModelType, string> = {
  text: "文本对话",
  image: "图像生成",
  transcription: "语音转录",
  "3d": "3D 生成",
}
