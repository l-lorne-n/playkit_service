/**
 * Shared Model Query Logic
 *
 * Provides a unified function for querying available models.
 * Used by both:
 * - /ai/[gameId]/models (existing endpoint)
 * - /ai/v2/models (new OpenAI-compatible endpoint)
 */

import { db } from "@playkit/db"
import { platform_model_templates, model_provider_groups } from "@playkit/db/schema"
import { eq, and, desc, asc, isNull, or, sql } from "@playkit/db/orm"
import { getDefaultModelMappings } from "@playkit/db"
import { getMultipleCircuitStatus, type CircuitState } from "@/lib/ai/circuit-breaker"

// ============================================================
// Types
// ============================================================

export interface QueryModelsOptions {
  /** Filter by model type: text, image, 3d, transcription */
  modelType?: string
  /** Exclude models that require unlock (for direct API endpoint) */
  excludeRequiresUnlock?: boolean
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
  const { modelType, excludeRequiresUnlock = false, includeDefaultMappings = true } = options

  // 1. Build base query
  const baseSelect = {
    model_name: platform_model_templates.model_name,
    model_description: platform_model_templates.model_description,
    model_type: platform_model_templates.model_type,
    series: platform_model_templates.series,
    icon: sql<string>`COALESCE(${model_provider_groups.icon}, ${platform_model_templates.icon})`,
    speed: platform_model_templates.speed,
    usd_cost_per_call: platform_model_templates.usd_cost_per_call,
    input_cost_usd_per_mtok: platform_model_templates.input_cost_usd_per_mtok,
    output_cost_usd_per_mtok: platform_model_templates.output_cost_usd_per_mtok,
    billing_enabled: platform_model_templates.billing_enabled,
    billing_mode: platform_model_templates.billing_mode,
    is_recommended: platform_model_templates.is_recommended,
    supports_image_input: model_provider_groups.supports_image_input,
    max_input_images: model_provider_groups.max_input_images,
    supports_audio_input: model_provider_groups.supports_audio_input,
    max_input_audios: model_provider_groups.max_input_audios,
    size_validation_mode: model_provider_groups.size_validation_mode,
    size_validation_max_width: model_provider_groups.size_validation_max_width,
    size_validation_max_height: model_provider_groups.size_validation_max_height,
    size_validation_multiplier: model_provider_groups.size_validation_multiplier,
    size_validation_enum: model_provider_groups.size_validation_enum,
  }

  // 2. Build where conditions
  const conditions = [
    eq(platform_model_templates.is_active, true),
    isNull(platform_model_templates.deleted_at),
  ]

  if (modelType) {
    conditions.push(eq(platform_model_templates.model_type, modelType))
  }

  if (excludeRequiresUnlock) {
    // Exclude models where the group requires unlock
    conditions.push(
      or(
        isNull(model_provider_groups.requires_unlock),
        eq(model_provider_groups.requires_unlock, false),
      )!,
    )
  }

  // 3. Execute query
  const orderClauses = modelType
    ? [desc(platform_model_templates.is_recommended), asc(platform_model_templates.series), asc(platform_model_templates.model_name)]
    : [asc(platform_model_templates.model_type), desc(platform_model_templates.is_recommended), asc(platform_model_templates.series), asc(platform_model_templates.model_name)]

  const templates = await db
    .select(baseSelect)
    .from(platform_model_templates)
    .leftJoin(
      model_provider_groups,
      eq(platform_model_templates.group_id, model_provider_groups.id),
    )
    .where(and(...conditions))
    .orderBy(...orderClauses)

  // 4. Deduplicate by model_name (same model, multiple providers → show once, keep highest price)
  const modelMap = new Map<string, (typeof templates)[number]>()
  for (const t of templates) {
    const existing = modelMap.get(t.model_name)
    if (!existing) {
      modelMap.set(t.model_name, { ...t })
    } else {
      if (Number(t.usd_cost_per_call) > Number(existing.usd_cost_per_call))
        existing.usd_cost_per_call = t.usd_cost_per_call
      if (Number(t.input_cost_usd_per_mtok) > Number(existing.input_cost_usd_per_mtok))
        existing.input_cost_usd_per_mtok = t.input_cost_usd_per_mtok
      if (Number(t.output_cost_usd_per_mtok) > Number(existing.output_cost_usd_per_mtok))
        existing.output_cost_usd_per_mtok = t.output_cost_usd_per_mtok
      if (t.is_recommended) existing.is_recommended = t.is_recommended
    }
  }
  const deduplicatedTemplates = Array.from(modelMap.values())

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
  const extractPricing = (t: any) => ({
    usd_per_call: Number(t.usd_cost_per_call) || 0,
    input_cost_usd_per_mtok: Number(t.input_cost_usd_per_mtok) || 0,
    output_cost_usd_per_mtok: Number(t.output_cost_usd_per_mtok) || 0,
    billing_mode: t.billing_mode || "token",
    billing_enabled: t.billing_enabled,
  })

  // 7. Format real models
  const realModels: ModelInfo[] = deduplicatedTemplates.map((t: any) => ({
    id: t.model_name,
    name: t.model_name,
    description: t.model_description,
    type: t.model_type || "text",
    series: t.series,
    icon: t.icon,
    speed: t.speed,
    status: mapCircuitToStatus(t.model_name),
    pricing: extractPricing(t),
    is_default: false,
    is_recommended: t.is_recommended || false,
    supports_image_input: t.supports_image_input || false,
    max_input_images: t.max_input_images || null,
    supports_audio_input: t.supports_audio_input || false,
    max_input_audios: t.max_input_audios || null,
    size_validation_mode: t.size_validation_mode || "free",
    size_validation_max_width: t.size_validation_max_width || null,
    size_validation_max_height: t.size_validation_max_height || null,
    size_validation_multiplier: t.size_validation_multiplier || null,
    size_validation_enum: t.size_validation_enum || null,
  }))

  // 7. Optionally include virtual default model mappings
  if (includeDefaultMappings) {
    const defaultMappings = await getDefaultModelMappings(
      modelType as "text" | "image" | "transcription" | undefined,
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
      pricing: extractPricing(mapping.template),
      is_default: true,
      maps_to: mapping.templateName,
      is_recommended: false,
      supports_image_input: false,
      max_input_images: null,
      supports_audio_input: false,
      max_input_audios: null,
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
