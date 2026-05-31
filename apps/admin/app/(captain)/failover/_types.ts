export const MODEL_TYPES = ["text", "image", "transcription", "tts", "3d"] as const
export type ModelTypeKey = (typeof MODEL_TYPES)[number]

export type AvailableFailoverTemplate = {
  id: string
  modelName: string
  provider: string
}

export type AvailableFailoverTemplatesByType = Record<
  ModelTypeKey,
  AvailableFailoverTemplate[]
>

export type GlobalLastResortSlot = {
  templateId: string | null
  modelName: string | null
}

export type GlobalLastResortView = {
  enabled: boolean
  byModelType: Record<ModelTypeKey, GlobalLastResortSlot>
}

export type CircuitBreakerView = {
  enabled: boolean
  failureThreshold: number
  resetTimeoutMs: number
  halfOpenMaxAttempts: number
}

export type FailoverEventView = {
  id: string
  requestId: string
  gameId: string | null
  originalModel: string
  actualModel: string
  modelType: string
  eventType: string
  success: boolean
  totalAttempts: number
  totalLatencyMs: number
  createdAt: string
}

export type FailoverStatsView = {
  totalEvents: number
  successCount: number
  failureCount: number
  successRate: number
  avgAttempts: number
  avgLatencyMs: number
  byEventType: Record<string, number>
  byErrorCategory: Record<string, number>
  byModelType: Record<string, number>
  topFailingModels: Array<{
    model: string
    failures: number
    modelType: string
  }>
}

export type StatsRange = "1h" | "24h" | "7d" | "30d"

export type FailoverDashboard = {
  circuitBreakerDb: CircuitBreakerView
  circuitBreakerRuntime: CircuitBreakerView
  globalLastResort: GlobalLastResortView
  openCircuits: string[]
  stats: FailoverStatsView
  events: FailoverEventView[]
  availableTemplates: AvailableFailoverTemplatesByType
  statsRange: StatsRange
}
