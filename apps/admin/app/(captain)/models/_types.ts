/**
 * Stage-4 view-model types for the catalog-driven admin Models page.
 *
 * The page renders three logical sections from the same loader payload:
 *
 *   Section A (read-only)  — the code-defined catalog: models + bindings.
 *   Section B (runtime)    — Redis override knobs per binding / per model.
 *   Section C (display)    — `model_display` rows: marketing badges + ordering.
 *
 * Catalog details still come from `@playkit/db/model-catalog`; this file just
 * names the merged shapes the UI consumes.
 */

export type ModelType = "text" | "image" | "transcription" | "tts" | "3d"

export type DisplayScope = "model" | "binding"

/** A `model_display` row, surfaced to the UI as either model- or binding-scoped. */
export type DisplayRowVM = {
  code: string
  scope: DisplayScope
  is_recommended: boolean
  display_order: number
  badge_text: string | null
  description_override: string | null
  icon_override: string | null
  updated_at: string
  updated_by: string | null
}

/** Active Redis override on a binding. Empty object = no override. */
export type BindingOverrideVM = {
  enabled?: boolean
  weight?: number
}

/** Active Redis override on a model group. Empty object = no override. */
export type ModelOverrideVM = {
  enabled?: boolean
  failoverEnabled?: boolean
  failoverMaxAttempts?: number
  failoverDelayMs?: number
}

export type CatalogPricingVM = {
  billingMode: "token" | "call" | "hybrid"
  usdCostPerCall: string
  inputUsdPerMtok: string
  outputUsdPerMtok: string
  billingEnabled: boolean
}

export type BindingRowVM = {
  /** `${modelName}@${providerId}` — primary key for Redis overrides + display. */
  code: string
  modelName: string
  /** Provider id from the catalog (e.g. `v36`). */
  provider: string
  /** Human-friendly provider name. */
  providerName: string
  /** Upstream model id (may differ from catalog `modelName`). */
  correspondingModelName: string
  /** Catalog-defined default weight (0..100). */
  defaultWeight: number
  /** Catalog-defined default enabled flag. */
  defaultEnabled: boolean
  pricing: CatalogPricingVM
  keyRef: string
  baseUrl: string
  /** Redis override for this binding (empty object if none). */
  override: BindingOverrideVM
  /** model_display row keyed by binding code (scope='binding'). */
  display: DisplayRowVM | null
}

export type ModelRowVM = {
  modelName: string
  modelType: ModelType
  /** Catalog-defined description (may be JSON i18n). */
  description: string
  icon: string | null
  series: string | null
  speed: number | null
  failoverDefault: {
    enabled: boolean
    maxAttempts: number
    delayMs: number
  }
  variantKinds: readonly string[]
  /** Redis override for this model (empty object if none). */
  override: ModelOverrideVM
  /** model_display row keyed by modelName (scope='model'). */
  display: DisplayRowVM | null
  bindings: BindingRowVM[]
}

export type ProviderRefVM = {
  id: string
  displayName: string
  /** Optional: aggregator providers (jiekou, 302ai) carry no provider-level sdkType. */
  sdkType?: string
  baseUrl: string
}

export type ModelsPageData = {
  models: ModelRowVM[]
  providers: ProviderRefVM[]
}

export const MODEL_TYPE_LABEL: Record<ModelType, string> = {
  text: "文本对话",
  image: "图像生成",
  transcription: "语音转文字",
  tts: "文字转语音",
  "3d": "3D 生成",
}
