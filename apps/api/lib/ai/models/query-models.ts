/**
 * Shared Model Query Logic
 *
 * Provides a unified function for querying available models.
 * Used by both:
 * - /ai/[gameId]/models (existing endpoint)
 * - /ai/v2/models (new OpenAI-compatible endpoint)
 */

import { getDefaultModelMappings, getActiveTemplates } from "@playkit/db"
import { ALL_MODELS, projectModel } from "@playkit/db/model-catalog"
import { getMultipleCircuitStatus, type CircuitState } from "@/lib/ai/circuit-breaker"

// ============================================================
// Types
// ============================================================

export interface QueryModelsOptions {
  /** Filter by model type: text, image, 3d, transcription */
  modelType?: string
  /** Include virtual default model mappings */
  includeDefaultMappings?: boolean
}

export interface ModelInfo {
  id: string
  name: string
  description: string | null
  type: string
  series: string | null
  icon: string | null
  speed: number | null
  status: "operational" | "degraded" | "down" | "unknown"
  pricing: {
    usd_per_call: number
    input_cost_usd_per_mtok: number
    output_cost_usd_per_mtok: number
    billing_mode: string
    billing_enabled: boolean | null
  }
  is_default: boolean
  maps_to?: string
  is_recommended: boolean
  supports_image_input: boolean
  max_input_images: number | null
  supports_audio_input: boolean
  max_input_audios: number | null
  supports_subtitle: boolean
  supports_subtitle_granularity: string[] | null
  size_validation_mode: string | null
  size_validation_max_width: number | null
  size_validation_max_height: number | null
  size_validation_multiplier: number | null
  size_validation_enum: string | null
}

// ============================================================
// Core Query
// ============================================================

/**
 * Query available models with optional filtering.
 * Shared between existing /ai/[gameId]/models and new /ai/v2/models.
 */
export async function queryAvailableModels(
  options: QueryModelsOptions = {},
): Promise<ModelInfo[]> {
  const { modelType, includeDefaultMappings = true } = options

  // Stage 5: model list comes from the catalog via routing-table. Group-level
  // capability fields (supports_image_input, size_validation_*, etc.) are
  // projected via projectModel() and looked up by model_name; binding-level
  // pricing and is_recommended come from the active templates.
  const groupByName = new Map<string, ReturnType<typeof projectModel>>()
  for (const m of ALL_MODELS) {
    if (modelType && m.modelType !== modelType) continue
    groupByName.set(m.modelName, projectModel(m))
  }

  const templates = await getActiveTemplates(
    modelType as 'text' | 'image' | 'transcription' | 'tts' | '3d' | undefined,
  )

  // 4. Deduplicate by model_name (same model, multiple providers → show once, keep highest price)
  type DedupRow = {
    model_name: string
    model_description: string | null
    model_type: string | null
    series: string | null
    icon: string | null
    speed: number | null
    usd_cost_per_call: number
    input_cost_usd_per_mtok: number
    output_cost_usd_per_mtok: number
    billing_enabled: boolean | null
    billing_mode: string | null
    is_recommended: boolean
  }
  const modelMap = new Map<string, DedupRow>()
  for (const t of templates) {
    const row: DedupRow = {
      model_name: t.model_name,
      model_description: t.model_description ?? null,
      model_type: t.model_type ?? null,
      series: t.series ?? null,
      icon: t.icon ?? null,
      speed: t.speed ?? null,
      usd_cost_per_call: Number(t.usd_cost_per_call ?? 0),
      input_cost_usd_per_mtok: Number(t.input_cost_usd_per_mtok ?? 0),
      output_cost_usd_per_mtok: Number(t.output_cost_usd_per_mtok ?? 0),
      billing_enabled: t.billing_enabled ?? null,
      billing_mode: t.billing_mode ?? null,
      is_recommended: Boolean(t.is_recommended),
    }
    const existing = modelMap.get(row.model_name)
    if (!existing) {
      modelMap.set(row.model_name, row)
    } else {
      if (row.usd_cost_per_call > existing.usd_cost_per_call)
        existing.usd_cost_per_call = row.usd_cost_per_call
      if (row.input_cost_usd_per_mtok > existing.input_cost_usd_per_mtok)
        existing.input_cost_usd_per_mtok = row.input_cost_usd_per_mtok
      if (row.output_cost_usd_per_mtok > existing.output_cost_usd_per_mtok)
        existing.output_cost_usd_per_mtok = row.output_cost_usd_per_mtok
      if (row.is_recommended) existing.is_recommended = true
    }
  }
  // Sort identical to legacy: (modelType?) recommended DESC, series ASC, model_name ASC.
  const deduplicatedTemplates = Array.from(modelMap.values()).sort((a, b) => {
    if (!modelType && (a.model_type ?? "") !== (b.model_type ?? "")) {
      return (a.model_type ?? "").localeCompare(b.model_type ?? "")
    }
    if (a.is_recommended !== b.is_recommended) return a.is_recommended ? -1 : 1
    if ((a.series ?? "") !== (b.series ?? "")) return (a.series ?? "").localeCompare(b.series ?? "")
    return a.model_name.localeCompare(b.model_name)
  })

  // 5. Fetch circuit breaker status for all models
  const modelNames = Array.from(modelMap.keys())
  let circuitStatuses: Record<string, { state: CircuitState }> = {}
  try {
    circuitStatuses = await getMultipleCircuitStatus(modelNames)
  } catch {
    // Redis unavailable — default to unknown
  }

  const mapCircuitToStatus = (modelName: string): ModelInfo["status"] => {
    const circuit = circuitStatuses[modelName]
    if (!circuit) return "unknown"
    switch (circuit.state) {
      case "open": return "down"
      case "half-open": return "degraded"
      case "closed": return "operational"
      default: return "unknown"
    }
  }

  // 6. Helper: extract pricing
  const extractPricing = (t: { usd_cost_per_call: number; input_cost_usd_per_mtok: number; output_cost_usd_per_mtok: number; billing_mode: string | null; billing_enabled: boolean | null }) => ({
    usd_per_call: t.usd_cost_per_call,
    input_cost_usd_per_mtok: t.input_cost_usd_per_mtok,
    output_cost_usd_per_mtok: t.output_cost_usd_per_mtok,
    billing_mode: t.billing_mode || "token",
    billing_enabled: t.billing_enabled,
  })

  // 7. Format real models. Group-level capability fields come from
  // projectModel(model) so we mirror the legacy left-join to MPG behavior.
  const realModels: ModelInfo[] = deduplicatedTemplates.map((t) => {
    const group = groupByName.get(t.model_name)
    return {
      id: t.model_name,
      name: t.model_name,
      description: t.model_description,
      type: t.model_type || "text",
      series: t.series,
      icon: t.icon ?? group?.icon ?? null,
      speed: t.speed,
      status: mapCircuitToStatus(t.model_name),
      pricing: extractPricing(t),
      is_default: false,
      is_recommended: t.is_recommended,
      supports_image_input: Boolean(group?.supports_image_input),
      max_input_images: group?.max_input_images ?? null,
      supports_audio_input: Boolean(group?.supports_audio_input),
      max_input_audios: group?.max_input_audios ?? null,
      supports_subtitle: Boolean(group?.supports_subtitle),
      supports_subtitle_granularity: group?.supports_subtitle_granularity ?? null,
      size_validation_mode: group?.size_validation_mode ?? "free",
      size_validation_max_width: group?.size_validation_max_width ?? null,
      size_validation_max_height: group?.size_validation_max_height ?? null,
      size_validation_multiplier: group?.size_validation_multiplier ?? null,
      size_validation_enum: (group?.size_validation_enum?.join(",") as string | null) ?? null,
    }
  })

  // 7. Optionally include virtual default model mappings
  if (includeDefaultMappings) {
    const defaultMappings = await getDefaultModelMappings(
      modelType as "text" | "image" | "transcription" | "tts" | undefined,
    )

    const virtualModels: ModelInfo[] = defaultMappings.map((mapping) => ({
      id: mapping.virtualName,
      name: mapping.virtualName,
      description: mapping.template.model_description || null,
      type: mapping.template.model_type || "text",
      series: mapping.template.series || null,
      icon: mapping.template.icon || null,
      speed: mapping.template.speed || null,
      status: mapCircuitToStatus(mapping.templateName),
      pricing: extractPricing({
        usd_cost_per_call: Number(mapping.template.usd_cost_per_call ?? 0),
        input_cost_usd_per_mtok: Number(mapping.template.input_cost_usd_per_mtok ?? 0),
        output_cost_usd_per_mtok: Number(mapping.template.output_cost_usd_per_mtok ?? 0),
        billing_mode: mapping.template.billing_mode ?? null,
        billing_enabled: mapping.template.billing_enabled ?? null,
      }),
      is_default: true,
      maps_to: mapping.templateName,
      is_recommended: false,
      supports_image_input: false,
      max_input_images: null,
      supports_audio_input: false,
      max_input_audios: null,
      supports_subtitle: false,
      supports_subtitle_granularity: null,
      size_validation_mode: null,
      size_validation_max_width: null,
      size_validation_max_height: null,
      size_validation_multiplier: null,
      size_validation_enum: null,
    }))

    return [...virtualModels, ...realModels]
  }

  return realModels
}

// ============================================================
// OpenAI Format
// ============================================================

/**
 * Format ModelInfo[] as OpenAI GET /v1/models response.
 */
export function formatModelsAsOpenAI(models: ModelInfo[]): object {
  const now = Math.floor(Date.now() / 1000)

  return {
    object: "list",
    data: models.map((m) => ({
      id: m.id,
      object: "model",
      created: now,
      owned_by: "playkit",
    })),
  }
}
