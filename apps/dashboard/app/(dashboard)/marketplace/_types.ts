import "server-only"

/** Public projection of a marketplace model (no provider / base_url / api_key). */
export type MarketplaceModel = {
  id: string
  modelName: string
  modelType: "text" | "image" | "transcription" | "3d" | "other"
  description: string | null
  series: string | null
  icon: string | null
  speed: number | null
  billingMode: "token" | "call" | "hybrid" | "other"
  usdPerCall: number
  inputUsdPerMtok: number
  outputUsdPerMtok: number
  isRecommended: boolean
}

export type DefaultModelLite = {
  modelName: string
  virtualName: string | null
  modelType: string | null
}
