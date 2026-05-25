/**
 * Global Failover Configuration
 *
 * Manages the global last resort model configuration by model type.
 * When all providers for a model fail, the system falls back to a
 * per-type global fallback model before giving up completely.
 *
 * Supports:
 * - text: Text generation models (chat, completion)
 * - image: Image generation models
 * - transcription: Audio transcription models
 * - 3d: 3D generation models
 */

import { eq, sql } from "drizzle-orm"
import { db } from "../drizzle"
import { platform_failover_config } from "../schema/schema"
import { PlatformModelTemplate } from "../types"
import { resolveKeyReference } from "./key-vault"
import { getRoutingTable } from "../routing-table"

// ============================================================================
// Types
// ============================================================================

export type ModelType = "text" | "image" | "transcription" | "3d"

export interface GlobalLastResortModelConfig {
  template_id: string | null
  model_name: string | null
}

export interface GlobalLastResortConfig {
  enabled: boolean
  by_model_type: {
    [key in ModelType]: GlobalLastResortModelConfig
  }
}

export interface CircuitBreakerConfig {
  enabled: boolean
  failure_threshold: number
  reset_timeout_ms: number
  half_open_max_attempts: number
}

export interface FullFailoverConfig {
  globalLastResort: GlobalLastResortConfig
  circuitBreaker: CircuitBreakerConfig
}

// Default configuration
const DEFAULT_GLOBAL_LAST_RESORT: GlobalLastResortConfig = {
  enabled: true,
  by_model_type: {
    text: { template_id: null, model_name: null },
    image: { template_id: null, model_name: null },
    transcription: { template_id: null, model_name: null },
    "3d": { template_id: null, model_name: null },
  },
}

const DEFAULT_CIRCUIT_BREAKER: CircuitBreakerConfig = {
  enabled: true,
  failure_threshold: 5,
  reset_timeout_ms: 60000,
  half_open_max_attempts: 1,
}

// ============================================================================
// Config Retrieval
// ============================================================================

/**
 * Get the global last resort configuration
 */
export async function getGlobalLastResortConfig(): Promise<GlobalLastResortConfig> {
  try {
    const result = await db
      .select()
      .from(platform_failover_config)
      .where(eq(platform_failover_config.config_key, 'global_last_resort'))

    if (result.length === 0) {
      return DEFAULT_GLOBAL_LAST_RESORT
    }

    const config = result[0].config_value as GlobalLastResortConfig
    return {
      enabled: config.enabled ?? true,
      by_model_type: {
        text: config.by_model_type?.text ?? { template_id: null, model_name: null },
        image: config.by_model_type?.image ?? { template_id: null, model_name: null },
        transcription: config.by_model_type?.transcription ?? { template_id: null, model_name: null },
        "3d": config.by_model_type?.["3d"] ?? { template_id: null, model_name: null },
      },
    }
  } catch (error) {
    console.error("[GLOBAL-FAILOVER] Failed to get config:", error)
    return DEFAULT_GLOBAL_LAST_RESORT
  }
}

/**
 * Get the circuit breaker configuration from database
 */
export async function getCircuitBreakerDbConfig(): Promise<CircuitBreakerConfig> {
  try {
    const result = await db
      .select()
      .from(platform_failover_config)
      .where(eq(platform_failover_config.config_key, 'circuit_breaker'))

    if (result.length === 0) {
      return DEFAULT_CIRCUIT_BREAKER
    }

    const config = result[0].config_value as CircuitBreakerConfig
    return {
      enabled: config.enabled ?? true,
      failure_threshold: config.failure_threshold ?? 5,
      reset_timeout_ms: config.reset_timeout_ms ?? 60000,
      half_open_max_attempts: config.half_open_max_attempts ?? 1,
    }
  } catch (error) {
    console.error("[GLOBAL-FAILOVER] Failed to get circuit breaker config:", error)
    return DEFAULT_CIRCUIT_BREAKER
  }
}

/**
 * Get full failover configuration
 */
export async function getFullFailoverConfig(): Promise<FullFailoverConfig> {
  const [globalLastResort, circuitBreaker] = await Promise.all([
    getGlobalLastResortConfig(),
    getCircuitBreakerDbConfig(),
  ])

  return { globalLastResort, circuitBreaker }
}

// ============================================================================
// Global Last Resort Model Retrieval
// ============================================================================

/**
 * Get the global last resort model template for a specific model type
 *
 * @param modelType - The type of model (text, image, transcription, 3d)
 * @returns The fallback template with decrypted API key, or null if not configured
 */
export async function getGlobalLastResort(
  modelType: ModelType
): Promise<PlatformModelTemplate | null> {
  try {
    const config = await getGlobalLastResortConfig()

    // Check if global last resort is enabled
    if (!config.enabled) {
      console.log("[GLOBAL-FAILOVER] Global last resort is disabled")
      return null
    }

    // Get the configuration for this model type
    const typeConfig = config.by_model_type[modelType]
    if (!typeConfig || !typeConfig.template_id) {
      console.log(`[GLOBAL-FAILOVER] No global last resort configured for type: ${modelType}`)
      return null
    }

    // Stage 5: template metadata comes from the routing-table (catalog
    // projected). We search across all in-memory templates for the
    // configured template id.
    const table = await getRoutingTable()
    if (!table) {
      console.warn("[GLOBAL-FAILOVER] Routing table unavailable in getGlobalLastResort")
      return null
    }
    let found: PlatformModelTemplate | null = null
    for (const list of table.templatesMap.values()) {
      const hit = list.find((t) => t.id === typeConfig.template_id)
      if (hit) {
        found = hit
        break
      }
    }
    if (!found) {
      for (const t of table.singleTemplateMap.values()) {
        if (t.id === typeConfig.template_id) {
          found = t
          break
        }
      }
    }

    if (!found) {
      console.warn(
        `[GLOBAL-FAILOVER] Configured template not found in routing table: ${typeConfig.template_id}`,
      )
      return null
    }

    const template: PlatformModelTemplate = {
      ...found,
      usd_cost_per_call: Number(found.usd_cost_per_call ?? 0),
      input_cost_usd_per_mtok: Number(found.input_cost_usd_per_mtok ?? 0),
      output_cost_usd_per_mtok: Number(found.output_cost_usd_per_mtok ?? 0),
    }

    // Resolve API key. Routing-table pre-decrypts exact key refs but pool
    // refs ("provider:*") still need per-call resolution.
    if (template.key_reference && (!template.api_key || template.api_key_pool)) {
      const resolved = await resolveKeyReference(template.key_reference)
      template.api_key = resolved.apiKey
      template.api_key_id = resolved.keyId
      template.api_key_pool = resolved.pool
    }

    return template
  } catch (error) {
    console.error("[GLOBAL-FAILOVER] Failed to get global last resort:", error)
    return null
  }
}

// ============================================================================
// Config Updates
// ============================================================================

/**
 * Set the global last resort model for a specific model type
 *
 * @param modelType - The type of model
 * @param templateId - The template ID to use as fallback (null to disable)
 * @param userId - The user making the change (for audit)
 */
export async function setGlobalLastResort(
  modelType: ModelType,
  templateId: string | null,
  userId?: string
): Promise<void> {
  try {
    // Get current config
    const currentConfig = await getGlobalLastResortConfig()

    // Stage 5: resolve template name via the routing-table (catalog projected).
    let modelName: string | null = null
    if (templateId) {
      const table = await getRoutingTable()
      if (table) {
        for (const list of table.templatesMap.values()) {
          const hit = list.find((t) => t.id === templateId)
          if (hit) {
            modelName = hit.model_name
            break
          }
        }
        if (!modelName) {
          for (const t of table.singleTemplateMap.values()) {
            if (t.id === templateId) {
              modelName = t.model_name
              break
            }
          }
        }
      }
    }

    // Update config
    const newConfig: GlobalLastResortConfig = {
      ...currentConfig,
      by_model_type: {
        ...currentConfig.by_model_type,
        [modelType]: {
          template_id: templateId,
          model_name: modelName,
        },
      },
    }

    // Upsert config
    await db
      .insert(platform_failover_config)
      .values({
        config_key: 'global_last_resort',
        config_value: newConfig,
        description: 'Global fallback models by type when all providers fail',
        updated_by: userId ?? null,
        updated_at: sql`NOW()`,
      })
      .onConflictDoUpdate({
        target: platform_failover_config.config_key,
        set: {
          config_value: newConfig,
          updated_by: userId ?? null,
          updated_at: sql`NOW()`,
        },
      })

    console.log(`[GLOBAL-FAILOVER] Set global last resort for ${modelType}: ${templateId ?? "disabled"}`)
  } catch (error) {
    console.error("[GLOBAL-FAILOVER] Failed to set global last resort:", error)
    throw error
  }
}

/**
 * Enable or disable global last resort
 */
export async function setGlobalLastResortEnabled(
  enabled: boolean,
  userId?: string
): Promise<void> {
  try {
    const currentConfig = await getGlobalLastResortConfig()
    const newConfig: GlobalLastResortConfig = {
      ...currentConfig,
      enabled,
    }

    await db
      .insert(platform_failover_config)
      .values({
        config_key: 'global_last_resort',
        config_value: newConfig,
        description: 'Global fallback models by type when all providers fail',
        updated_by: userId ?? null,
        updated_at: sql`NOW()`,
      })
      .onConflictDoUpdate({
        target: platform_failover_config.config_key,
        set: {
          config_value: newConfig,
          updated_by: userId ?? null,
          updated_at: sql`NOW()`,
        },
      })

    console.log(`[GLOBAL-FAILOVER] Global last resort ${enabled ? "enabled" : "disabled"}`)
  } catch (error) {
    console.error("[GLOBAL-FAILOVER] Failed to set enabled state:", error)
    throw error
  }
}

/**
 * Update circuit breaker configuration in database
 */
export async function setCircuitBreakerDbConfig(
  config: Partial<CircuitBreakerConfig>,
  userId?: string
): Promise<void> {
  try {
    const currentConfig = await getCircuitBreakerDbConfig()
    const newConfig: CircuitBreakerConfig = {
      ...currentConfig,
      ...config,
    }

    await db
      .insert(platform_failover_config)
      .values({
        config_key: 'circuit_breaker',
        config_value: newConfig,
        description: 'Circuit breaker configuration for model-level failover',
        updated_by: userId ?? null,
        updated_at: sql`NOW()`,
      })
      .onConflictDoUpdate({
        target: platform_failover_config.config_key,
        set: {
          config_value: newConfig,
          updated_by: userId ?? null,
          updated_at: sql`NOW()`,
        },
      })

    console.log("[GLOBAL-FAILOVER] Circuit breaker config updated:", newConfig)
  } catch (error) {
    console.error("[GLOBAL-FAILOVER] Failed to set circuit breaker config:", error)
    throw error
  }
}

// ============================================================================
// Available Templates for Selection
// ============================================================================

/**
 * Get available templates for global last resort selection.
 *
 * Stage 5: source is the routing-table (catalog projected).
 */
export async function getAvailableTemplatesForGlobalLastResort(): Promise<
  Record<ModelType, Array<{ id: string; model_name: string; provider: string }>>
> {
  const result: Record<ModelType, Array<{ id: string; model_name: string; provider: string }>> = {
    text: [],
    image: [],
    transcription: [],
    "3d": [],
  }
  try {
    const table = await getRoutingTable()
    if (!table) {
      console.warn("[GLOBAL-FAILOVER] Routing table unavailable in getAvailableTemplatesForGlobalLastResort")
      return result
    }

    const all: PlatformModelTemplate[] = []
    for (const list of table.templatesMap.values()) all.push(...list)
    for (const t of table.singleTemplateMap.values()) all.push(t)

    // Deduplicate by id (a template can appear in both groupMap and
    // singleTemplateMap if it's the only binding for a model).
    const seen = new Set<string>()
    for (const t of all) {
      if (seen.has(t.id)) continue
      seen.add(t.id)
      const modelType = (t.model_type as ModelType | undefined) ?? "text"
      if (result[modelType]) {
        result[modelType].push({
          id: t.id,
          model_name: t.model_name,
          provider: t.provider,
        })
      }
    }

    for (const k of Object.keys(result) as ModelType[]) {
      result[k].sort((a, b) => a.model_name.localeCompare(b.model_name))
    }
    return result
  } catch (error) {
    console.error("[GLOBAL-FAILOVER] Failed to get available templates:", error)
    return result
  }
}

// ============================================================================
// Per-Model Fallback Override
// ============================================================================

/**
 * Get the fallback template for a specific model.
 *
 * Stage 5: per-model fallback used to live in
 * `model_provider_groups.fallback_template_id`. That table is gone; the
 * catalog has no per-model fallback hook today, so this function always
 * returns null. Callers should rely on the global last-resort by type.
 *
 * If a per-model fallback story comes back, it should live in the catalog
 * (`CatalogFailover` or a sibling field) and be projected through
 * routing-table.
 */
export async function getModelSpecificFallback(
  _modelName: string,
): Promise<PlatformModelTemplate | null> {
  return null
}

/**
 * Get the effective fallback template for a model
 * Priority: model-specific fallback > global last resort by type
 */
export async function getEffectiveFallback(
  modelName: string,
  modelType: ModelType
): Promise<{ template: PlatformModelTemplate; source: "model_specific" | "global_last_resort" } | null> {
  // 1. Try model-specific fallback first
  const modelFallback = await getModelSpecificFallback(modelName)
  if (modelFallback) {
    return { template: modelFallback, source: "model_specific" }
  }

  // 2. Fall back to global last resort by type
  const globalFallback = await getGlobalLastResort(modelType)
  if (globalFallback) {
    return { template: globalFallback, source: "global_last_resort" }
  }

  return null
}
