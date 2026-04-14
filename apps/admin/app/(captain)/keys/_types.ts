export type KeyStatus = "normal" | "warning" | "errors" | "disabled"

export type KeyExpiryStatus = "valid" | "warning" | "expired"

export type KeyRow = {
  id: string
  provider: string
  keyName: string
  description: string
  isActive: boolean
  usageCount: number
  consecutiveErrors: number
  lastUsedAt: string | null
  lastSuccessAt: string | null
  lastErrorAt: string | null
  expiresAt: string | null
  createdAt: string | null
  updatedAt: string | null
}

export type KeyListResult = {
  rows: KeyRow[]
  total: number
}

export type ProviderOption = {
  value: string
  label: string
}

export type TemplateUsingKey = {
  id: string
  modelName: string
  correspondingModelName: string
  provider: string
  isActive: boolean
}

export type TestKeyResult = {
  success: boolean
  error: string | null
  responseTime: number
  testedModel: string | null
}
