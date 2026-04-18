export type ModelType = "text" | "image" | "transcription" | "3d"

export type ProviderInfoRow = {
  id: string
  provider: string
  correspondingModelName: string
  baseUrl: string
  weight: number
  isActive: boolean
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

export type ModelsPageData = {
  groups: ModelGroupRow[]
  templates: TemplateRow[]
  providers: ProviderMeta[]
  keys: KeyMeta[]
}

export const MODEL_TYPE_LABEL: Record<ModelType, string> = {
  text: "文本对话",
  image: "图像生成",
  transcription: "语音转录",
  "3d": "3D 生成",
}
