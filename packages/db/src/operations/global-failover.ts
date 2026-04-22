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

import { eq, and, sql, isNull } from "drizzle-orm"
import { db } from "../drizzle"
import {
  platform_failover_config,
  platform_model_templates,
  model_provider_groups
} from "../schema/schema"
import { PlatformModelTemplate } from "../types"
import { decryptApiKey } from "../encryption"
import { resolveKeyReference } from "./key-vault"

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

    // Fetch the template
    const result = await db
      .select()
      .from(platform_model_templates)
      .where(
        and(
          eq(platform_model_templates.id, typeConfig.template_id),
          eq(platform_model_templates.is_active, true),
          isNull(platform_model_templates.deleted_at)
        )
      )
      .limit(1)

    if (result.length === 0) {
      console.warn(
        `[GLOBAL-FAILOVER] Configured template not found or inactive: ${typeConfig.template_id}`
      )
      return null
    }

    const rawTemplate = result[0]
    const template: PlatformModelTemplate = {
      ...rawTemplate,
      usd_cost_per_call: Number(rawTemplate.usd_cost_per_call),
      input_cost_usd_per_mtok: Number(rawTemplate.input_cost_usd_per_mtok),
      output_cost_usd_per_mtok: Number(rawTemplate.output_cost_usd_per_mtok),
    } as PlatformModelTemplate

    // Decrypt API key
    if (template.key_reference) {
      const resolved = await resolveKeyReference(template.key_reference)
      template.api_key = resolved.apiKey
      template.api_key_id = resolved.keyId
      template.api_key_pool = resolved.pool
    } else if (template.api_key) {
      template.api_key = await decryptApiKey(template.api_key)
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

    // Get template name if template is set
    let modelName: string | null = null
    if (templateId) {
      const template = await db
        .select({ model_name: platform_model_templates.model_name })
        .from(platform_model_templates)
        .where(
          and(
            eq(platform_model_templates.id, templateId),
            eq(platform_model_templates.is_active, true),
            isNull(platform_model_templates.deleted_at)
          )
        )

      if (template.length > 0) {
        modelName = template[0].model_name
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
 * Get available templates for global last resort selection
 * Returns active templates grouped by model type
 */
export async function getAvailableTemplatesForGlobalLastResort(): Promise<
  Record<ModelType, Array<{ id: string; model_name: string; provider: string }>>
> {
  try {
    const templates = await db
      .select({
        id: platform_model_templates.id,
        model_name: platform_model_templates.model_name,
        provider: platform_model_templates.provider,
        model_type: platform_model_templates.model_type,
      })
      .from(platform_model_templates)
      .where(
        and(
          eq(platform_model_templates.is_active, true),
          isNull(platform_model_templates.deleted_at)
        )
      )
      .orderBy(platform_model_templates.model_name)

    const result: Record<ModelType, Array<{ id: string; model_name: string; provider: string }>> = {
      text: [],
      image: [],
      transcription: [],
      "3d": [],
    }

    for (const t of templates) {
      const modelType = t.model_type as ModelType
      if (modelType && result[modelType]) {
        result[modelType].push({
          id: t.id!,
          model_name: t.model_name,
          provider: t.provider,
        })
      }
    }

    return result
  } catch (error) {
    console.error("[GLOBAL-FAILOVER] Failed to get available templates:", error)
    return {
      text: [],
      image: [],
      transcription: [],
      "3d": [],
    }
  }
}

// ============================================================================
// Per-Model Fallback Override
// ============================================================================

/**
 * Get the fallback template for a specific model (from model_provider_groups)
 * This overrides the global last resort if configured
 */
export async function getModelSpecificFallback(
  modelName: string
): Promise<PlatformModelTemplate | null> {
  try {
    // Check if the model has a specific fallback configured in model_provider_groups
    const result = await db
      .select({
        fallback_template_id: model_provider_groups.fallback_template_id,
        id: platform_model_templates.id,
        model_name: platform_model_templates.model_name,
        corresponding_model_name: platform_model_templates.corresponding_model_name,
        provider: platform_model_templates.provider,
        base_url: platform_model_templates.base_url,
        api_key: platform_model_templates.api_key,
        is_active: platform_model_templates.is_active,
        created_at: platform_model_templates.created_at,
        updated_at: platform_model_templates.updated_at,
        billing_enabled: platform_model_templates.billing_enabled,
        billing_mode: platform_model_templates.billing_mode,
        model_description: platform_model_templates.model_description,
        series: platform_model_templates.series,
        model_type: platform_model_templates.model_type,
        key_reference: platform_model_templates.key_reference,
        icon: platform_model_templates.icon,
        size_validation_mode: platform_model_templates.size_validation_mode,
        size_validation_max_width: platform_model_templates.size_validation_max_width,
        size_validation_max_height: platform_model_templates.size_validation_max_height,
        size_validation_multiplier: platform_model_templates.size_validation_multiplier,
        size_validation_enum: platform_model_templates.size_validation_enum,
        is_recommended: platform_model_templates.is_recommended,
        deleted_at: platform_model_templates.deleted_at,
        usd_cost_per_call: platform_model_templates.usd_cost_per_call,
        input_cost_usd_per_mtok: platform_model_templates.input_cost_usd_per_mtok,
        output_cost_usd_per_mtok: platform_model_templates.output_cost_usd_per_mtok,
        speed: platform_model_templates.speed,
        group_id: platform_model_templates.group_id,
        weight: platform_model_templates.weight,
      })
      .from(model_provider_groups)
      .innerJoin(
        platform_model_templates,
        eq(model_provider_groups.fallback_template_id, platform_model_templates.id)
      )
      .where(
        and(
          eq(model_provider_groups.model_name, modelName),
          isNull(model_provider_groups.deleted_at),
          eq(platform_model_templates.is_active, true),
          isNull(platform_model_templates.deleted_at)
        )
      )
      .limit(1)

    if (result.length === 0) {
      return null
    }

    const rawTemplate = result[0]
    const template: PlatformModelTemplate = {
      ...rawTemplate,
      usd_cost_per_call: Number(rawTemplate.usd_cost_per_call),
      input_cost_usd_per_mtok: Number(rawTemplate.input_cost_usd_per_mtok),
      output_cost_usd_per_mtok: Number(rawTemplate.output_cost_usd_per_mtok),
    } as PlatformModelTemplate

    // Decrypt API key
    if (template.key_reference) {
      const resolved = await resolveKeyReference(template.key_reference)
      template.api_key = resolved.apiKey
      template.api_key_id = resolved.keyId
      template.api_key_pool = resolved.pool
    } else if (template.api_key) {
      template.api_key = await decryptApiKey(template.api_key)
    }

    return template
  } catch (error) {
    console.error("[GLOBAL-FAILOVER] Failed to get model-specific fallback:", error)
    return null
  }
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
