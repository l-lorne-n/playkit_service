export type RerouteRow = {
  id: string
  sourceModelName: string
  targetModelName: string
  isActive: boolean
  rerouteType: "alias" | "default_models" | "temporary"
  reason: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
}

export type RerouteStats = {
  totalReroutes: number
  activeReroutes: number
  inactiveReroutes: number
}

export type AvailableModel = {
  modelName: string
  modelType: "text" | "image" | "transcription" | "tts" | "3d"
}

export type RerouteListResult = {
  rows: RerouteRow[]
  stats: RerouteStats
  availableModels: AvailableModel[]
}

export type LoopCheckResult = {
  hasLoop: boolean
  loopPath?: string[]
}
