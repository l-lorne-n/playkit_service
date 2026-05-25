/**
 * Model Provider Groups - 多 Provider 支持
 *
 * 支持同一模型名称配置多个 provider，实现：
 * - 容错降级 (Failover)
 * - 负载均衡 (Load Balancing)
 * - A/B 测试 (Weighted Distribution)
 */

// `after` 通过 dynamic import 使用，避免将 next/server 的 server-only 标记
// 污染任何间接 import 本模块的 client component
function after(fn: () => Promise<void> | void): void {
  import("next/server").then((mod) => mod.after(fn)).catch(() => {
    Promise.resolve().then(fn).catch((e) => {
      console.error("[DB] after fallback failed", e)
    })
  })
}
import { eq, and, or, desc, sql, isNull, isNotNull, count, inArray, ne } from "drizzle-orm"
import { db } from "../drizzle"
import { model_provider_groups, platform_model_templates } from "../schema/schema"
import { ModelProviderGroup, PlatformModelTemplate, ProviderSelectionResult } from "../types"
import { resolveModelWithLoopDetection } from "./model-reroutes"
import { decryptApiKey } from "../encryption"
import { resolveKeyReference } from "./key-vault"
import { getRedis } from "../redis"
import {
  getRoutingTable,
  resolveReroute as rtResolveReroute,
  getRouteForModel as rtGetRouteForModel,
  getSingleTemplate as rtGetSingleTemplate,
  getDecryptedKey as rtGetDecryptedKey,
  selectProvider as rtSelectProvider,
  updateHealthInMemory,
} from "../routing-table"

// ============================================================================
// Redis Keys for Health Tracking
//
// TODO(stage-5): Provider health tracking currently lives in Redis (failure
// counts, last_failure timestamp, EMA latency). It is NOT catalog data and
// stays mutable at runtime; the Stage-3 routing-table cutover does not change
// it. Stage-5 plans to slim `platform_model_templates` to
// (id, code, created_at, deleted_at), so any future move of these counters to
// another table would need to be coordinated then. Today they touch no
// `platform_model_templates` columns at all (the previous column-based design
// was already retired) — this comment is just a guard rail for Stage-5
// planning.
// ============================================================================

const PROVIDER_HEALTH_PREFIX = "provider:health"
const GROUP_CACHE_PREFIX = "model:group"
const TEMPLATES_CACHE_PREFIX = "model:group:templates"
const GROUP_CACHE_TTL = 300 // 5 minutes
const HEALTH_TTL = 3600 // 1 hour

export function getProviderHealthKey(templateId: string, field: string): string {
  return `${PROVIDER_HEALTH_PREFIX}:${templateId}:${field}`
}

// ============================================================================
// Provider Health Tracking (Redis)
// ============================================================================

/**
 * Record provider failure in Redis
 */
export async function recordProviderFailure(templateId: string): Promise<number> {
  try {
    const redis = getRedis()
    const key = getProviderHealthKey(templateId, "failures")

    const failures = await redis.incr(key)
    await redis.expire(key, HEALTH_TTL) // Auto-reset after 1 hour

    // Sync to in-memory health map
    updateHealthInMemory(templateId, failures)

    // Record last failure timestamp
    await redis.set(
      getProviderHealthKey(templateId, "last_failure"),
      Date.now().toString(),
      "EX",
      HEALTH_TTL
    )

    return failures
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to record provider failure:", error)
    return 0
  }
}

/**
 * Record provider success in Redis (clears failure count)
 */
export async function recordProviderSuccess(templateId: string, latencyMs: number): Promise<void> {
  try {
    const redis = getRedis()

    // Sync to in-memory health map
    updateHealthInMemory(templateId, 0)

    // Clear failure count
    await redis.del(getProviderHealthKey(templateId, "failures"))

    // Update latency (exponential moving average)
    const latencyKey = getProviderHealthKey(templateId, "latency")
    const currentLatency = await redis.get(latencyKey)
    const newLatency = currentLatency
      ? Math.round(Number(currentLatency) * 0.8 + latencyMs * 0.2)
      : latencyMs
    await redis.set(latencyKey, newLatency.toString(), "EX", HEALTH_TTL)
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to record provider success:", error)
  }
}

/**
 * Async (fire-and-forget) version of recordProviderFailure
 * Uses Next.js after() API to avoid blocking the response
 */
export function recordProviderFailureAsync(templateId: string): void {
  after(async () => {
    await recordProviderFailure(templateId)
  })
}

/**
 * Async (fire-and-forget) version of recordProviderSuccess
 * Uses Next.js after() API to avoid blocking the response
 */
export function recordProviderSuccessAsync(templateId: string, latencyMs: number): void {
  after(async () => {
    await recordProviderSuccess(templateId, latencyMs)
  })
}

/**
 * Get current failure count for a provider
 */
export async function getProviderFailures(templateId: string): Promise<number> {
  try {
    const redis = getRedis()
    const failures = await redis.get(getProviderHealthKey(templateId, "failures"))
    return failures ? parseInt(failures, 10) : 0
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to get provider failures:", error)
    return 0
  }
}

/**
 * Get full health info for a provider
 */
export async function getProviderHealthInfo(templateId: string): Promise<{
  failures: number
  lastFailure: number | null
  latency: number | null
  isHealthy: boolean
}> {
  try {
    const redis = getRedis()
    const [failures, lastFailure, latency] = await Promise.all([
      redis.get(getProviderHealthKey(templateId, "failures")),
      redis.get(getProviderHealthKey(templateId, "last_failure")),
      redis.get(getProviderHealthKey(templateId, "latency")),
    ])

    const failureCount = failures ? parseInt(failures, 10) : 0

    return {
      failures: failureCount,
      lastFailure: lastFailure ? parseInt(lastFailure, 10) : null,
      latency: latency ? parseInt(latency, 10) : null,
      isHealthy: failureCount < MAX_CONSECUTIVE_FAILURES,
    }
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to get provider health info:", error)
    return { failures: 0, lastFailure: null, latency: null, isHealthy: true }
  }
}

/**
 * Manually reset provider health status (clear all failure data)
 */
export async function resetProviderHealth(templateId: string): Promise<void> {
  try {
    const redis = getRedis()
    await Promise.all([
      redis.del(getProviderHealthKey(templateId, "failures")),
      redis.del(getProviderHealthKey(templateId, "last_failure")),
    ])
    console.log(`[MODEL-GROUPS] Reset health status for provider: ${templateId}`)
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to reset provider health:", error)
    throw error
  }
}

/**
 * Reset health status for all providers in a group
 */
export async function resetGroupHealth(groupId: string): Promise<number> {
  try {
    const templates = await getGroupTemplates(groupId)
    await Promise.all(templates.map((t) => resetProviderHealth(t.id)))
    console.log(`[MODEL-GROUPS] Reset health status for ${templates.length} providers in group: ${groupId}`)
    return templates.length
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to reset group health:", error)
    throw error
  }
}

/**
 * Get health counts for a group from Redis
 * Returns { healthyCount, unhealthyCount } based on real-time Redis data
 */
export async function getGroupHealthCounts(groupId: string): Promise<{
  healthyCount: number
  unhealthyCount: number
  totalCount: number
}> {
  try {
    const templates = await getGroupTemplates(groupId)
    const healthChecks = await Promise.all(
      templates.map(async (t) => ({
        templateId: t.id,
        isHealthy: await isProviderHealthy(t.id),
      }))
    )

    const healthyCount = healthChecks.filter((h) => h.isHealthy).length
    const unhealthyCount = healthChecks.filter((h) => !h.isHealthy).length

    return {
      healthyCount,
      unhealthyCount,
      totalCount: templates.length,
    }
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to get group health counts:", error)
    return { healthyCount: 0, unhealthyCount: 0, totalCount: 0 }
  }
}

/**
 * Get health counts for multiple groups from Redis
 */
export async function getBulkGroupHealthCounts(groupIds: string[]): Promise<Map<string, {
  healthyCount: number
  unhealthyCount: number
  totalCount: number
}>> {
  const results = new Map<string, { healthyCount: number; unhealthyCount: number; totalCount: number }>()

  await Promise.all(
    groupIds.map(async (groupId) => {
      const counts = await getGroupHealthCounts(groupId)
      results.set(groupId, counts)
    })
  )

  return results
}

// ============================================================================
// Group Operations
// ============================================================================

/**
 * Get provider group by model name (with caching)
 *
 * Data source: routing-table (in-memory groupMap). When the routing table is
 * unavailable, falls back to Redis-cached DB query.
 */
export async function getProviderGroup(modelName: string): Promise<ModelProviderGroup | null> {
  try {
    // --- Fast path: routing table available ---
    const table = await getRoutingTable()
    if (table) {
      return table.groupMap.get(modelName) ?? null
    }

    // --- Fallback: Redis-cached DB query ---
    console.warn("[MODEL-GROUPS] Routing table unavailable, falling back to Redis/DB (getProviderGroup)")
    const redis = getRedis()
    const cacheKey = `${GROUP_CACHE_PREFIX}:${modelName}`

    // Try cache first
    const cached = await redis.get(cacheKey)
    if (cached) {
      return JSON.parse(cached)
    }

    // Query database
    const result = await db
      .select()
      .from(model_provider_groups)
      .where(
        and(
          eq(model_provider_groups.model_name, modelName),
          isNull(model_provider_groups.deleted_at)
        )
      )
      .limit(1)

    if (result.length === 0) {
      return null
    }

    const group = result[0] as ModelProviderGroup

    // Cache the result
    await redis.set(cacheKey, JSON.stringify(group), "EX", GROUP_CACHE_TTL)

    return group
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to get provider group:", error)
    return null
  }
}

/**
 * Get all templates in a group (with caching)
 *
 * Data source: routing-table (in-memory templatesMap). Routing-table already
 * filters to active+non-deleted templates and pre-sorts by weight DESC, so the
 * fast path mirrors the legacy DB query. Falls back to Redis/DB on table miss.
 */
export async function getGroupTemplates(groupId: string): Promise<PlatformModelTemplate[]> {
  try {
    // --- Fast path: routing table available ---
    const table = await getRoutingTable()
    if (table) {
      const list = table.templatesMap.get(groupId) ?? []
      // Match legacy ordering: weight DESC. (templatesMap order is not
      // guaranteed by routing-table.ts; sort here to stay deterministic.)
      return [...list].sort((a, b) => b.weight - a.weight)
    }

    // --- Fallback: Redis-cached DB query ---
    console.warn("[MODEL-GROUPS] Routing table unavailable, falling back to Redis/DB (getGroupTemplates)")
    const redis = getRedis()
    const cacheKey = `${TEMPLATES_CACHE_PREFIX}:${groupId}`

    // Try cache first
    const cached = await redis.get(cacheKey)
    if (cached) {
      return JSON.parse(cached)
    }

    // Query database (excluding sensitive api_key)
    const result = await db
      .select({
        id: platform_model_templates.id,
        model_name: platform_model_templates.model_name,
        corresponding_model_name: platform_model_templates.corresponding_model_name,
        provider: platform_model_templates.provider,
        base_url: platform_model_templates.base_url,
        key_reference: platform_model_templates.key_reference,
        usd_cost_per_call: platform_model_templates.usd_cost_per_call,
        input_cost_usd_per_mtok: platform_model_templates.input_cost_usd_per_mtok,
        output_cost_usd_per_mtok: platform_model_templates.output_cost_usd_per_mtok,
        is_active: platform_model_templates.is_active,
        is_recommended: platform_model_templates.is_recommended,
        billing_enabled: platform_model_templates.billing_enabled,
        billing_mode: platform_model_templates.billing_mode,
        model_type: platform_model_templates.model_type,
        model_description: platform_model_templates.model_description,
        series: platform_model_templates.series,
        icon: platform_model_templates.icon,
        speed: platform_model_templates.speed,
        size_validation_mode: platform_model_templates.size_validation_mode,
        size_validation_max_width: platform_model_templates.size_validation_max_width,
        size_validation_max_height: platform_model_templates.size_validation_max_height,
        size_validation_multiplier: platform_model_templates.size_validation_multiplier,
        size_validation_enum: platform_model_templates.size_validation_enum,
        deleted_at: platform_model_templates.deleted_at,
        created_at: platform_model_templates.created_at,
        updated_at: platform_model_templates.updated_at,
        group_id: platform_model_templates.group_id,
        weight: platform_model_templates.weight,
        supports_image_input: platform_model_templates.supports_image_input,
        max_input_images: platform_model_templates.max_input_images,
        is_multimodal_text_model: platform_model_templates.is_multimodal_text_model,
        size_aspect_ratio_map: platform_model_templates.size_aspect_ratio_map,
        context_window: platform_model_templates.context_window,
        max_output_tokens: platform_model_templates.max_output_tokens,
        supports_reasoning: platform_model_templates.supports_reasoning,
        supports_tool_call: platform_model_templates.supports_tool_call,
        supports_structured_output: platform_model_templates.supports_structured_output,
      })
      .from(platform_model_templates)
      .where(
        and(
          eq(platform_model_templates.group_id, groupId),
          eq(platform_model_templates.is_active, true),
          isNull(platform_model_templates.deleted_at)
        )
      )
      .orderBy(desc(platform_model_templates.weight))

    const templates = result as any as PlatformModelTemplate[]

    // Cache the result (without api_key)
    if (templates.length > 0) {
      await redis.set(cacheKey, JSON.stringify(templates), "EX", GROUP_CACHE_TTL)
    }

    return templates
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to get group templates:", error)
    return []
  }
}

/**
 * Invalidate group cache
 */
export async function invalidateGroupCache(groupId: string, modelName: string): Promise<void> {
  try {
    const redis = getRedis()
    await redis.del(`${GROUP_CACHE_PREFIX}:${modelName}`)
    await redis.del(`${TEMPLATES_CACHE_PREFIX}:${groupId}`)
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to invalidate cache:", error)
  }

  // Also invalidate the in-memory routing table (L1 + L2)
  const { invalidateRoutingTable } = await import("../routing-table")
  await invalidateRoutingTable()
}

// ============================================================================
// Provider Selection
// ============================================================================

const MAX_CONSECUTIVE_FAILURES = 5 // Threshold for unhealthy provider

/**
 * Check if a provider is healthy based on Redis failure count
 */
async function isProviderHealthy(templateId: string): Promise<boolean> {
  const failures = await getProviderFailures(templateId)
  return failures < MAX_CONSECUTIVE_FAILURES
}

/**
 * Get bulk health status for multiple providers using Redis MGET
 * Returns a Map of templateId -> failure count
 *
 * This is more efficient than calling getProviderFailures() N times
 * as it uses a single Redis MGET call.
 */
export async function getBulkProviderHealth(
  templateIds: string[]
): Promise<Map<string, number>> {
  const result = new Map<string, number>()

  if (templateIds.length === 0) {
    return result
  }

  try {
    const redis = getRedis()
    const keys = templateIds.map((id) => getProviderHealthKey(id, "failures"))

    // Single MGET call for all failure counts
    const values = await redis.mget(...keys)

    templateIds.forEach((id, index) => {
      const value = values[index]
      result.set(id, value ? parseInt(value, 10) : 0)
    })
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to get bulk provider health:", error)
    // On error, assume all providers are healthy (0 failures)
    templateIds.forEach((id) => result.set(id, 0))
  }

  return result
}

/**
 * Filter templates to only include healthy providers (optimized with bulk query)
 */
async function filterHealthyProviders(
  templates: PlatformModelTemplate[]
): Promise<PlatformModelTemplate[]> {
  if (templates.length === 0) {
    return []
  }

  // Use bulk query for efficiency
  const healthMap = await getBulkProviderHealth(templates.map((t) => t.id))

  return templates.filter((t) => {
    const failures = healthMap.get(t.id) ?? 0
    return failures < MAX_CONSECUTIVE_FAILURES
  })
}

/**
 * Select a provider using weighted random selection
 *
 * Weight semantics:
 * - 0: Only used for failover (not selected in normal weighted selection)
 * - 1-100: Proportional weight for random selection
 */
export async function selectProviderByWeight(
  templates: PlatformModelTemplate[],
  excludeIds: string[] = []
): Promise<PlatformModelTemplate | null> {
  // Filter out excluded templates
  let available = templates.filter((t) => !excludeIds.includes(t.id))

  if (available.length === 0) {
    return null
  }

  // Filter healthy providers
  const healthyTemplates = await filterHealthyProviders(available)

  // If all healthy providers are excluded, try unhealthy ones as last resort
  available = healthyTemplates.length > 0 ? healthyTemplates : available

  if (available.length === 0) {
    return null
  }

  // First pass: Select from templates with weight > 0
  const weightedTemplates = available.filter((t) => t.weight > 0)

  if (weightedTemplates.length > 0) {
    // Calculate total weight
    const totalWeight = weightedTemplates.reduce((sum, t) => sum + t.weight, 0)

    if (totalWeight > 0) {
      // Random selection based on weight
      let random = Math.random() * totalWeight
      for (const template of weightedTemplates) {
        random -= template.weight
        if (random <= 0) {
          return template
        }
      }
      // Fallback to first weighted template
      return weightedTemplates[0]
    }
  }

  // If no weighted templates, select from all available (for failover-only templates)
  return available[0]
}

// ============================================================================
// Model Resolution with Provider Selection
// ============================================================================

/**
 * Resolve model name and select a provider
 *
 * This is the main entry point for multi-provider support.
 * It handles:
 * 1. Model reroutes (aliases)
 * 2. Provider groups (multi-provider)
 * 3. Single template (legacy)
 */
export async function resolveModelWithProviderSelection(
  modelName: string,
  excludeIds: string[] = []
): Promise<ProviderSelectionResult | null> {
  console.log(`[MODEL-RESOLVE] Input: model="${modelName}", excludeIds=[${excludeIds.join(',')}]`)
  const resolveStart = Date.now()

  // Try in-memory routing table (0ms on warm instance)
  const tableStart = Date.now()
  console.log("[MODEL-RESOLVE] Fetching routing table...")
  const table = await getRoutingTable()
  console.log(`[MODEL-RESOLVE] Routing table fetch completed (${Date.now() - tableStart}ms), available=${!!table}`)

  if (!table) {
    console.warn("[MODEL-RESOLVE] Routing table unavailable, falling back to legacy DB queries")
    return await resolveModelWithProviderSelectionLegacy(modelName, excludeIds)
  }

  // === All operations below are pure in-memory, 0 network calls ===

  // 1. Reroute: memory Map lookup
  const finalModelName = rtResolveReroute(table, modelName)
  console.log(`[MODEL-RESOLVE] Reroute: "${modelName}" -> "${finalModelName}" (in-memory)`)

  // 2+3. Group + Templates: memory Map lookup
  const route = rtGetRouteForModel(table, finalModelName)

  if (!route) {
    // Single template fallback (also in-memory)
    const single = rtGetSingleTemplate(table, finalModelName)
    if (!single) {
      console.log(`[MODEL-RESOLVE] Result: FAILED - not found in routing table`)
      return null
    }
    const isPool = (single.key_reference ?? "").endsWith(":*")
    const keyEntry = isPool ? null : rtGetDecryptedKey(table, single.key_reference ?? "")
    console.log(`[MODEL-RESOLVE] Result: SUCCESS - direct/legacy mode (in-memory, ${Date.now() - resolveStart}ms total)`)
    return {
      template: {
        ...single,
        api_key: keyEntry?.apiKey ?? (isPool ? null : single.api_key),
        api_key_id: keyEntry?.keyId ?? null,
        api_key_pool: isPool,
      },
      group: null,
      alternatives: [],
      selectionReason: "direct",
      attemptIndex: 0,
    }
  }

  // 4. Weighted selection + health filtering (in-memory)
  const selected = rtSelectProvider(route.templates, excludeIds)
  if (!selected) {
    console.warn(`[MODEL-GROUPS] All providers excluded for: ${finalModelName}`)
    console.log(`[MODEL-RESOLVE] Result: FAILED - all providers excluded`)
    return null
  }

  // 5. API key: pre-decrypted in memory for exact refs; pool refs ("provider:*") stay unresolved
  //    and will be resolved per-attempt by failover-wrapper.
  const selectedIsPool = (selected.key_reference ?? "").endsWith(":*")
  const selectedKeyEntry = selectedIsPool ? null : rtGetDecryptedKey(table, selected.key_reference ?? "")
  const template = {
    ...selected,
    api_key: selectedKeyEntry?.apiKey ?? (selectedIsPool ? null : selected.api_key),
    api_key_id: selectedKeyEntry?.keyId ?? null,
    api_key_pool: selectedIsPool,
  }

  const selectionReason = excludeIds.length > 0 ? "failover" : "weighted"
  const alternativeTemplates = route.templates
    .filter(t => t.id !== selected.id)
    .map(t => {
      const altIsPool = (t.key_reference ?? "").endsWith(":*")
      const altKeyEntry = altIsPool ? null : rtGetDecryptedKey(table, t.key_reference ?? "")
      return {
        ...t,
        api_key: altKeyEntry?.apiKey ?? (altIsPool ? null : t.api_key),
        api_key_id: altKeyEntry?.keyId ?? null,
        api_key_pool: altIsPool,
      }
    })

  console.log(`[MODEL-RESOLVE] Selected: provider=${template.provider}, reason=${selectionReason} (in-memory, ${Date.now() - resolveStart}ms total, 0 network calls)`)
  return {
    template,
    group: route.group,
    alternatives: alternativeTemplates,
    selectionReason,
    attemptIndex: excludeIds.length,
  }
}

/**
 * Legacy model resolution via serial DB/Redis queries.
 * Kept as fallback when in-memory routing table is unavailable.
 */
async function resolveModelWithProviderSelectionLegacy(
  modelName: string,
  excludeIds: string[] = []
): Promise<ProviderSelectionResult | null> {
  console.log(`[MODEL-RESOLVE-LEGACY] Starting legacy resolution for "${modelName}"`)

  try {
    const rerouteStart = Date.now()
    console.log("[MODEL-RESOLVE-LEGACY] Querying reroute...")
    const rerouteResult = await resolveModelWithLoopDetection(modelName)
    console.log(`[MODEL-RESOLVE-LEGACY] Reroute query completed (${Date.now() - rerouteStart}ms)`)
    if (rerouteResult.hasLoop) {
      console.error(`[MODEL-GROUPS] Model reroute loop detected: ${rerouteResult.loopPath}`)
      return null
    }

    const finalModelName = rerouteResult.finalModel
    console.log(`[MODEL-RESOLVE-LEGACY] Reroute result: finalModel="${finalModelName}", wasRerouted=${modelName !== finalModelName}`)

    const groupStart = Date.now()
    console.log("[MODEL-RESOLVE-LEGACY] Querying provider group...")
    let group = await getProviderGroup(finalModelName)
    console.log(`[MODEL-RESOLVE-LEGACY] Group query completed (${Date.now() - groupStart}ms): found=${!!group}`)

    if (!group) {
      const tplGroupStart = Date.now()
      console.log("[MODEL-RESOLVE-LEGACY] Querying template with group...")
      const templateWithGroup = await findTemplateWithGroup(finalModelName)
      console.log(`[MODEL-RESOLVE-LEGACY] Template-with-group query completed (${Date.now() - tplGroupStart}ms): found=${!!templateWithGroup}`)
      if (templateWithGroup) {
        const groupByIdStart = Date.now()
        console.log("[MODEL-RESOLVE-LEGACY] Querying group by ID...")
        group = await getProviderGroupById(templateWithGroup.group_id!)
        console.log(`[MODEL-RESOLVE-LEGACY] Group-by-ID query completed (${Date.now() - groupByIdStart}ms): found=${!!group}`)
      }
    }

    if (group) {
      const templatesStart = Date.now()
      console.log("[MODEL-RESOLVE-LEGACY] Querying group templates...")
      const templates = await getGroupTemplates(group.id)
      console.log(`[MODEL-RESOLVE-LEGACY] Templates query completed (${Date.now() - templatesStart}ms): count=${templates.length}`)

      if (templates.length === 0) {
        console.warn(`[MODEL-GROUPS] No active templates for group: ${finalModelName}`)
        return null
      }

      const selectStart = Date.now()
      console.log("[MODEL-RESOLVE-LEGACY] Selecting provider by weight...")
      const selectedTemplate = await selectProviderByWeight(templates, excludeIds)
      console.log(`[MODEL-RESOLVE-LEGACY] Provider selection completed (${Date.now() - selectStart}ms)`)

      if (!selectedTemplate) {
        console.warn(`[MODEL-GROUPS] All providers excluded for: ${finalModelName}`)
        return null
      }

      const selectionReason = excludeIds.length > 0 ? "failover" : "weighted"

      const keyStart = Date.now()
      console.log("[MODEL-RESOLVE-LEGACY] Resolving API key...")
      const template = await resolveTemplateApiKey(selectedTemplate)
      console.log(`[MODEL-RESOLVE-LEGACY] API key resolved (${Date.now() - keyStart}ms)`)

      const alternativeTemplates = templates.filter((t) => t.id !== selectedTemplate.id)

      console.log(`[MODEL-RESOLVE-LEGACY] Result: SUCCESS - group mode, alternatives=${alternativeTemplates.length}`)
      return {
        template,
        group,
        alternatives: alternativeTemplates,
        selectionReason,
        attemptIndex: excludeIds.length,
      }
    }

    const singleStart = Date.now()
    console.log("[MODEL-RESOLVE-LEGACY] Querying single template...")
    const singleTemplate = await getSingleTemplate(finalModelName)
    console.log(`[MODEL-RESOLVE-LEGACY] Single template query completed (${Date.now() - singleStart}ms): found=${!!singleTemplate}`)

    if (!singleTemplate) {
      return null
    }

    console.log(`[MODEL-RESOLVE-LEGACY] Result: SUCCESS - direct/legacy mode`)
    return {
      template: singleTemplate,
      group: null,
      alternatives: [],
      selectionReason: "direct",
      attemptIndex: 0,
    }
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to resolve model with provider selection:", error)
    return null
  }
}

/**
 * Find a template by model_name that has a group_id
 * Used to resolve models where the group has a different model_name than the template
 */
async function findTemplateWithGroup(modelName: string): Promise<{ id: string; group_id: string } | null> {
  try {
    const result = await db
      .select({
        id: platform_model_templates.id,
        group_id: platform_model_templates.group_id,
      })
      .from(platform_model_templates)
      .where(
        and(
          eq(platform_model_templates.model_name, modelName),
          eq(platform_model_templates.is_active, true),
          isNull(platform_model_templates.deleted_at),
          isNotNull(platform_model_templates.group_id)
        )
      )
      .limit(1)

    if (result.length === 0) {
      return null
    }

    return { id: result[0].id, group_id: result[0].group_id! }
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to find template with group:", error)
    return null
  }
}

/**
 * Get a single template by model name (legacy mode)
 */
async function getSingleTemplate(modelName: string): Promise<PlatformModelTemplate | null> {
  console.log(`[MODEL-RESOLVE] getSingleTemplate: looking for model="${modelName}" with group_id=NULL`)

  try {
    const result = await db
      .select()
      .from(platform_model_templates)
      .where(
        and(
          eq(platform_model_templates.model_name, modelName),
          eq(platform_model_templates.is_active, true),
          isNull(platform_model_templates.deleted_at),
          isNull(platform_model_templates.group_id)
        )
      )
      .limit(1)

    if (result.length === 0) {
      // Check if template exists but has group_id (to help diagnose the issue)
      const templateWithGroup = await db
        .select({
          id: platform_model_templates.id,
          model_name: platform_model_templates.model_name,
          group_id: platform_model_templates.group_id,
          is_active: platform_model_templates.is_active,
          deleted_at: platform_model_templates.deleted_at,
        })
        .from(platform_model_templates)
        .where(eq(platform_model_templates.model_name, modelName))
        .limit(5)

      if (templateWithGroup.length > 0) {
        console.log(`[MODEL-RESOLVE] getSingleTemplate: Found ${templateWithGroup.length} template(s) with this name but filtered out:`)
        templateWithGroup.forEach((t, i) => {
          console.log(`[MODEL-RESOLVE]   [${i}] id=${t.id}, group_id=${t.group_id || 'null'}, is_active=${t.is_active}, deleted=${!!t.deleted_at}`)
        })
      } else {
        console.log(`[MODEL-RESOLVE] getSingleTemplate: No templates found with model_name="${modelName}"`)
      }

      console.warn(`[MODEL-GROUPS] No active template found for model: ${modelName}`)
      return null
    }

    const template = result[0] as any as PlatformModelTemplate
    console.log(`[MODEL-RESOLVE] getSingleTemplate: found template id=${template.id}, provider=${template.provider}`)

    return await resolveTemplateApiKey(template)
  } catch (error) {
    console.error("[MODEL-GROUPS] Failed to get single template:", error)
    return null
  }
}

/**
 * Resolve API key for a template.
 * 精确引用：返回 template 带上 api_key / api_key_id。
 * 池引用 "provider:*"：此函数当场挑 consecutive_errors 最小的 key 作为 initial-pick，
 * 但 failover-wrapper 看见 api_key_pool=true 会忽略这个 initial-pick，自己走池循环、
 * per-attempt 重新挑。initial-pick 仅对"不走 failover-wrapper 的路径"生效。
 */
export async function resolveTemplateApiKey(
  template: PlatformModelTemplate
): Promise<PlatformModelTemplate> {
  try {
    if (template.key_reference) {
      const resolved = await resolveKeyReference(template.key_reference)
      return {
        ...template,
        api_key: resolved.apiKey,
        api_key_id: resolved.keyId,
        api_key_pool: resolved.pool,
      }
    } else if (template.api_key) {
      const decryptedKey = await decryptApiKey(template.api_key)
      return { ...template, api_key: decryptedKey }
    }
    return template
  } catch (error) {
    console.error(`[MODEL-GROUPS] Failed to resolve API key for template ${template.id}:`, error)
    throw error
  }
}

// ============================================================================
// Admin CRUD Operations
// ============================================================================

/**
 * Create a new provider group
 */
export async function createProviderGroup(data: {
  modelName: string
  modelType?: "text" | "image" | "transcription" | "3d"
  description?: string
  enableFailover?: boolean
  maxFailoverAttempts?: number
  failoverDelayMs?: number
  icon?: string
  // Image input capability
  supportsImageInput?: boolean
  maxInputImages?: number
  // Audio input capability
  supportsAudioInput?: boolean
  maxInputAudios?: number
  // Image output size validation
  sizeValidationMode?: string
  sizeValidationMaxWidth?: number
  sizeValidationMaxHeight?: number
  sizeValidationMultiplier?: number
  sizeValidationEnum?: string[]
  sizeAspectRatioMap?: Record<string, string>
}): Promise<ModelProviderGroup> {
  console.warn("[DEPRECATED] createProviderGroup writes to DB; this path will return 410 in Stage 4 (admin UI will switch to Redis overrides)")
  const result = await db
    .insert(model_provider_groups)
    .values({
      model_name: data.modelName,
      model_type: data.modelType || "text",
      description: data.description || null,
      enable_failover: data.enableFailover ?? true,
      max_failover_attempts: data.maxFailoverAttempts ?? 3,
      failover_delay_ms: data.failoverDelayMs ?? 500,
      icon: data.icon || null,
      // Image input capability
      supports_image_input: data.supportsImageInput ?? false,
      max_input_images: data.maxInputImages ?? null,
      // Audio input capability
      supports_audio_input: data.supportsAudioInput ?? false,
      max_input_audios: data.maxInputAudios ?? null,
      // Image output size validation
      size_validation_mode: data.sizeValidationMode || "free",
      size_validation_max_width: data.sizeValidationMaxWidth ?? null,
      size_validation_max_height: data.sizeValidationMaxHeight ?? null,
      size_validation_multiplier: data.sizeValidationMultiplier ?? null,
      size_validation_enum: data.sizeValidationEnum ?? null,
      size_aspect_ratio_map: data.sizeAspectRatioMap ?? null,
    })
    .returning()

  return result[0] as ModelProviderGroup
}

/**
 * Update a provider group
 */
export async function updateProviderGroup(
  groupId: string,
  data: {
    modelName?: string
    modelType?: "text" | "image" | "transcription" | "3d"
    description?: string
    enableFailover?: boolean
    maxFailoverAttempts?: number
    failoverDelayMs?: number
    isVisible?: boolean
    icon?: string | null
    // Image input capability
    supportsImageInput?: boolean
    maxInputImages?: number
    // Audio input capability
    supportsAudioInput?: boolean
    maxInputAudios?: number
    // Image output size validation
    sizeValidationMode?: string
    sizeValidationMaxWidth?: number
    sizeValidationMaxHeight?: number
    sizeValidationMultiplier?: number
    sizeValidationEnum?: string[]
    sizeAspectRatioMap?: Record<string, string>
  }
): Promise<ModelProviderGroup | null> {
  console.warn("[DEPRECATED] updateProviderGroup writes to DB; this path will return 410 in Stage 4 (admin UI will switch to Redis overrides)")
  // Get current group for cache invalidation
  const current = await db
    .select({ model_name: model_provider_groups.model_name })
    .from(model_provider_groups)
    .where(eq(model_provider_groups.id, groupId))
    .limit(1)

  if (current.length === 0) return null

  // Build update object with only non-undefined values
  const updateData: Record<string, any> = {
    updated_at: sql`NOW()`,
  }

  if (data.modelName !== undefined) updateData.model_name = data.modelName
  if (data.modelType !== undefined) updateData.model_type = data.modelType
  if (data.description !== undefined) updateData.description = data.description
  if (data.enableFailover !== undefined) updateData.enable_failover = data.enableFailover
  if (data.maxFailoverAttempts !== undefined) updateData.max_failover_attempts = data.maxFailoverAttempts
  if (data.failoverDelayMs !== undefined) updateData.failover_delay_ms = data.failoverDelayMs
  if (data.isVisible !== undefined) updateData.is_visible = data.isVisible
  if (data.icon !== undefined) updateData.icon = data.icon
  // Image input capability
  if (data.supportsImageInput !== undefined) updateData.supports_image_input = data.supportsImageInput
  if (data.maxInputImages !== undefined) updateData.max_input_images = data.maxInputImages
  // Audio input capability
  if (data.supportsAudioInput !== undefined) updateData.supports_audio_input = data.supportsAudioInput
  if (data.maxInputAudios !== undefined) updateData.max_input_audios = data.maxInputAudios
  // Image output size validation
  if (data.sizeValidationMode !== undefined) updateData.size_validation_mode = data.sizeValidationMode
  if (data.sizeValidationMaxWidth !== undefined) updateData.size_validation_max_width = data.sizeValidationMaxWidth
  if (data.sizeValidationMaxHeight !== undefined) updateData.size_validation_max_height = data.sizeValidationMaxHeight
  if (data.sizeValidationMultiplier !== undefined) updateData.size_validation_multiplier = data.sizeValidationMultiplier
  if (data.sizeValidationEnum !== undefined) updateData.size_validation_enum = data.sizeValidationEnum
  if (data.sizeAspectRatioMap !== undefined) updateData.size_aspect_ratio_map = data.sizeAspectRatioMap

  const result = await db
    .update(model_provider_groups)
    .set(updateData)
    .where(eq(model_provider_groups.id, groupId))
    .returning()

  if (result.length > 0) {
    await invalidateGroupCache(groupId, current[0].model_name)
  }

  return result[0] as ModelProviderGroup
}

/**
 * Delete a provider group (soft delete)
 * Also deactivates all associated templates
 */
export async function deleteProviderGroup(groupId: string): Promise<void> {
  console.warn("[DEPRECATED] deleteProviderGroup writes to DB; this path will return 410 in Stage 4 (admin UI will switch to Redis overrides)")
  const current = await db
    .select({ model_name: model_provider_groups.model_name })
    .from(model_provider_groups)
    .where(eq(model_provider_groups.id, groupId))
    .limit(1)

  if (current.length === 0) return

  // Soft delete the group
  await db
    .update(model_provider_groups)
    .set({ deleted_at: sql`NOW()` })
    .where(eq(model_provider_groups.id, groupId))

  // Soft-delete all associated templates
  await db
    .update(platform_model_templates)
    .set({ is_active: false, deleted_at: sql`NOW()`, updated_at: sql`NOW()` })
    .where(eq(platform_model_templates.group_id, groupId))

  await invalidateGroupCache(groupId, current[0].model_name)
}

/**
 * Permanently delete a provider group (hard delete)
 * The group must already be deactivated (deleted_at set) before permanent deletion.
 * Also permanently deletes all associated templates.
 */
export async function permanentlyDeleteProviderGroup(groupId: string): Promise<boolean> {
  console.warn("[DEPRECATED] permanentlyDeleteProviderGroup writes to DB; this path will return 410 in Stage 4 (admin UI will switch to Redis overrides)")
  // Check that the group exists
  const current = await db
    .select({
      id: model_provider_groups.id,
      model_name: model_provider_groups.model_name,
      deleted_at: model_provider_groups.deleted_at,
    })
    .from(model_provider_groups)
    .where(eq(model_provider_groups.id, groupId))
    .limit(1)

  if (current.length === 0) return false

  // Must be deactivated first (deleted_at must be set)
  if (current[0].deleted_at == null) {
    throw new Error("需要先停用模型组，才能永久删除")
  }

  try {
    // Permanently delete all associated templates (CASCADE will handle model_usage)
    await db
      .delete(platform_model_templates)
      .where(eq(platform_model_templates.group_id, groupId))

    // Permanently delete the group (CASCADE handles legacy unlock tables retained for history)
    await db
      .delete(model_provider_groups)
      .where(eq(model_provider_groups.id, groupId))
  } catch (error) {
    // FK constraint violation (e.g. generation_tasks still referencing templates)
    const msg = error instanceof Error ? error.message : String(error)
    if (msg.includes("violates foreign key constraint")) {
      throw new Error("无法永久删除：仍有关联的任务记录引用此组的模板，请等待任务完成后重试")
    }
    throw error
  }

  await invalidateGroupCache(groupId, current[0].model_name)

  return true
}

/**
 * Restore a soft-deleted provider group
 * Also reactivates all associated templates
 */
export async function restoreProviderGroup(groupId: string): Promise<ModelProviderGroup | null> {
  console.warn("[DEPRECATED] restoreProviderGroup writes to DB; this path will return 410 in Stage 4 (admin UI will switch to Redis overrides)")
  const result = await db
    .update(model_provider_groups)
    .set({ deleted_at: null, updated_at: sql`NOW()` })
    .where(eq(model_provider_groups.id, groupId))
    .returning()

  if (result.length > 0) {
    // Reactivate all associated templates (clear soft-delete and re-enable)
    await db
      .update(platform_model_templates)
      .set({ is_active: true, deleted_at: null, updated_at: sql`NOW()` })
      .where(eq(platform_model_templates.group_id, groupId))

    await invalidateGroupCache(groupId, result[0].model_name)
  }

  return result.length > 0 ? (result[0] as ModelProviderGroup) : null
}

/**
 * Get all provider groups
 */
export async function getAllProviderGroups(): Promise<ModelProviderGroup[]> {
  const result = await db
    .select()
    .from(model_provider_groups)
    .where(isNull(model_provider_groups.deleted_at))
    .orderBy(desc(model_provider_groups.created_at))

  return result as ModelProviderGroup[]
}

/**
 * Get provider group by ID
 */
export async function getProviderGroupById(groupId: string): Promise<ModelProviderGroup | null> {
  const result = await db
    .select()
    .from(model_provider_groups)
    .where(
      and(
        eq(model_provider_groups.id, groupId),
        isNull(model_provider_groups.deleted_at)
      )
    )
    .limit(1)

  return result.length > 0 ? (result[0] as ModelProviderGroup) : null
}

/**
 * Assign template to a group
 */
export async function assignTemplateToGroup(
  templateId: string,
  groupId: string,
  weight: number = 100
): Promise<void> {
  console.warn("[DEPRECATED] assignTemplateToGroup writes to DB; this path will return 410 in Stage 4 (admin UI will switch to Redis overrides)")
  // Validate that the target group exists and is not deleted
  const group = await db
    .select({ id: model_provider_groups.id, deleted_at: model_provider_groups.deleted_at })
    .from(model_provider_groups)
    .where(eq(model_provider_groups.id, groupId))
    .limit(1)

  if (group.length === 0) {
    throw new Error("目标模型组不存在")
  }
  if (group[0].deleted_at != null) {
    throw new Error("目标模型组已被停用，无法分配模板")
  }

  await db
    .update(platform_model_templates)
    .set({ group_id: groupId, weight, updated_at: sql`NOW()` })
    .where(eq(platform_model_templates.id, templateId))

  // Invalidate template cache
  const fullGroup = await getProviderGroupById(groupId)
  if (fullGroup) {
    await invalidateGroupCache(groupId, fullGroup.model_name)
  }
}

/**
 * Remove template from group (soft delete)
 */
export async function removeTemplateFromGroup(templateId: string): Promise<void> {
  console.warn("[DEPRECATED] removeTemplateFromGroup writes to DB; this path will return 410 in Stage 4 (admin UI will switch to Redis overrides)")
  // Get current group for cache invalidation
  const template = await db
    .select({ group_id: platform_model_templates.group_id })
    .from(platform_model_templates)
    .where(eq(platform_model_templates.id, templateId))
    .limit(1)

  const groupId = template[0]?.group_id

  // Soft delete the template
  await db
    .update(platform_model_templates)
    .set({ deleted_at: sql`NOW()`, is_active: false, updated_at: sql`NOW()` })
    .where(eq(platform_model_templates.id, templateId))

  if (groupId) {
    const group = await getProviderGroupById(groupId)
    if (group) {
      await invalidateGroupCache(groupId, group.model_name)
    }
  }
}

/**
 * Update template weight
 */
export async function updateTemplateWeight(templateId: string, weight: number): Promise<void> {
  console.warn("[DEPRECATED] updateTemplateWeight writes to DB; this path will return 410 in Stage 4 (admin UI will switch to Redis overrides)")
  const template = await db
    .select({ group_id: platform_model_templates.group_id })
    .from(platform_model_templates)
    .where(eq(platform_model_templates.id, templateId))
    .limit(1)

  const groupId = template[0]?.group_id

  await db
    .update(platform_model_templates)
    .set({ weight, updated_at: sql`NOW()` })
    .where(eq(platform_model_templates.id, templateId))

  if (groupId) {
    const group = await getProviderGroupById(groupId)
    if (group) {
      await invalidateGroupCache(groupId, group.model_name)
    }
  }
}

// ============================================================================
// Admin Query Functions (with stats)
// ============================================================================

export interface ModelProviderGroupWithStats extends ModelProviderGroup {
  template_count: number
  total_weight: number
  healthy_count: number
  unhealthy_count: number
}

export interface GroupTemplateInfo {
  id: string
  model_name: string
  corresponding_model_name: string
  provider: string
  base_url: string
  weight: number
  is_active: boolean
  // Health tracking is now in Redis, fetched via /api/admin/provider-health
}

/**
 * Get all provider groups with statistics (for admin UI)
 * Note: Health counts (healthy_count, unhealthy_count) are fetched separately from Redis
 */
export async function getProviderGroupsWithStats(options?: {
  modelType?: "text" | "image" | "transcription" | "3d"
}): Promise<ModelProviderGroupWithStats[]> {
  // Build WHERE conditions
  const conditions = [isNull(model_provider_groups.deleted_at)]

  if (options?.modelType) {
    conditions.push(eq(model_provider_groups.model_type, options.modelType))
  }

  // Query with aggregations
  const result = await db
    .select({
      id: model_provider_groups.id,
      model_name: model_provider_groups.model_name,
      model_type: model_provider_groups.model_type,
      description: model_provider_groups.description,
      enable_failover: model_provider_groups.enable_failover,
      max_failover_attempts: model_provider_groups.max_failover_attempts,
      failover_delay_ms: model_provider_groups.failover_delay_ms,
      is_visible: model_provider_groups.is_visible,
      fallback_template_id: model_provider_groups.fallback_template_id,
      icon: model_provider_groups.icon,
      created_at: model_provider_groups.created_at,
      updated_at: model_provider_groups.updated_at,
      deleted_at: model_provider_groups.deleted_at,
      // Image capability fields
      supports_image_input: model_provider_groups.supports_image_input,
      max_input_images: model_provider_groups.max_input_images,
      // Audio capability fields
      supports_audio_input: model_provider_groups.supports_audio_input,
      max_input_audios: model_provider_groups.max_input_audios,
      size_validation_mode: model_provider_groups.size_validation_mode,
      size_validation_max_width: model_provider_groups.size_validation_max_width,
      size_validation_max_height: model_provider_groups.size_validation_max_height,
      size_validation_multiplier: model_provider_groups.size_validation_multiplier,
      size_validation_enum: model_provider_groups.size_validation_enum,
      size_aspect_ratio_map: model_provider_groups.size_aspect_ratio_map,
      // Aggregations
      template_count: sql<number>`COALESCE(COUNT(${platform_model_templates.id}), 0)::int`,
      total_weight: sql<number>`COALESCE(SUM(${platform_model_templates.weight}), 0)::int`,
    })
    .from(model_provider_groups)
    .leftJoin(
      platform_model_templates,
      and(
        eq(platform_model_templates.group_id, model_provider_groups.id),
        isNull(platform_model_templates.deleted_at),
        eq(platform_model_templates.is_active, true)
      )
    )
    .where(and(...conditions))
    .groupBy(model_provider_groups.id)
    .orderBy(desc(model_provider_groups.created_at))

  // Fetch health counts from Redis for all groups
  const groups = result as Array<Omit<ModelProviderGroupWithStats, 'healthy_count' | 'unhealthy_count'>>
  const healthCounts = await getBulkGroupHealthCounts(groups.map(g => g.id))

  // Merge health counts into results
  return groups.map(group => ({
    ...group,
    healthy_count: healthCounts.get(group.id)?.healthyCount ?? group.template_count,
    unhealthy_count: healthCounts.get(group.id)?.unhealthyCount ?? 0,
  }))
}

/**
 * Get templates for a group with health status (for admin UI)
 * Excludes sensitive api_key field
 */
export async function getGroupTemplatesForAdmin(groupId: string): Promise<GroupTemplateInfo[]> {
  const result = await db
    .select({
      id: platform_model_templates.id,
      model_name: platform_model_templates.model_name,
      corresponding_model_name: platform_model_templates.corresponding_model_name,
      provider: platform_model_templates.provider,
      base_url: platform_model_templates.base_url,
      weight: platform_model_templates.weight,
      is_active: platform_model_templates.is_active,
    })
    .from(platform_model_templates)
    .where(
      and(
        eq(platform_model_templates.group_id, groupId),
        isNull(platform_model_templates.deleted_at)
      )
    )
    .orderBy(desc(platform_model_templates.weight), platform_model_templates.created_at)

  // Health status is now tracked in Redis, fetched separately via /api/admin/provider-health
  return result as GroupTemplateInfo[]
}

/**
 * Get available templates (not in any group) for assignment
 */
export async function getAvailableTemplatesForGroup(
  modelType?: "text" | "image" | "transcription" | "3d"
): Promise<Array<{ id: string; model_name: string; provider: string; corresponding_model_name: string }>> {
  const conditions = [
    isNull(platform_model_templates.group_id),
    eq(platform_model_templates.is_active, true),
    isNull(platform_model_templates.deleted_at),
  ]

  if (modelType) {
    conditions.push(eq(platform_model_templates.model_type, modelType))
  }

  const result = await db
    .select({
      id: platform_model_templates.id,
      model_name: platform_model_templates.model_name,
      provider: platform_model_templates.provider,
      corresponding_model_name: platform_model_templates.corresponding_model_name,
    })
    .from(platform_model_templates)
    .where(and(...conditions))
    .orderBy(platform_model_templates.model_name)

  return result as Array<{ id: string; model_name: string; provider: string; corresponding_model_name: string }>
}

/**
 * Check if model name is available for a new group
 */
export async function isModelNameAvailable(modelName: string, excludeGroupId?: string): Promise<boolean> {
  const conditions = [
    eq(model_provider_groups.model_name, modelName),
    isNull(model_provider_groups.deleted_at),
  ]

  if (excludeGroupId) {
    conditions.push(ne(model_provider_groups.id, excludeGroupId))
  }

  const result = await db
    .select({ count: count() })
    .from(model_provider_groups)
    .where(and(...conditions))

  return Number(result[0].count) === 0
}

// ============================================================================
// Platform Models - Aggregated View for Admin
// ============================================================================

export interface ProviderInfo {
  id: string
  provider: string
  corresponding_model_name: string
  base_url: string
  weight: number
  is_active: boolean
  // Health tracking is now in Redis, fetched via /api/admin/provider-health
}

export interface ModelWithProviders {
  group_id: string
  model_name: string
  model_type: "text" | "image" | "transcription" | "3d"
  description: string | null
  series: string | null
  icon: string | null
  speed: number | null
  is_recommended: boolean
  enable_failover: boolean
  max_failover_attempts: number
  failover_delay_ms: number
  is_visible: boolean
  deleted_at: string | null
  created_at: string
  updated_at: string
  provider_count: number
  healthy_count: number
  unhealthy_count: number
  total_weight: number
  providers: ProviderInfo[]
  // Image capability fields
  supports_image_input?: boolean | null
  max_input_images?: number | null
  // Audio capability fields
  supports_audio_input?: boolean | null
  max_input_audios?: number | null
  size_validation_mode?: string | null
  size_validation_max_width?: number | null
  size_validation_max_height?: number | null
  size_validation_multiplier?: number | null
  size_validation_enum?: string[] | null
  size_aspect_ratio_map?: Record<string, string> | null
}

/**
 * Get all models with their providers for admin UI
 * Aggregates data from model_provider_groups and platform_model_templates
 * Health counts are fetched from Redis
 */
export async function getModelsWithProvidersForAdmin(options?: {
  modelType?: "text" | "image" | "transcription" | "3d"
  includeDeleted?: boolean
  search?: string
}): Promise<ModelWithProviders[]> {
  const includeDeleted = options?.includeDeleted ?? false

  // Build WHERE conditions
  const conditions = []
  if (!includeDeleted) {
    conditions.push(isNull(model_provider_groups.deleted_at))
  }
  if (options?.modelType) {
    conditions.push(eq(model_provider_groups.model_type, options.modelType))
  }

  // Single unified query - conditions handled dynamically
  const result = await db
    .select({
      group_id: model_provider_groups.id,
      model_name: model_provider_groups.model_name,
      model_type: model_provider_groups.model_type,
      description: model_provider_groups.description,
      enable_failover: model_provider_groups.enable_failover,
      max_failover_attempts: model_provider_groups.max_failover_attempts,
      failover_delay_ms: model_provider_groups.failover_delay_ms,
      is_visible: model_provider_groups.is_visible,
      deleted_at: model_provider_groups.deleted_at,
      created_at: model_provider_groups.created_at,
      updated_at: model_provider_groups.updated_at,
      // Image capability fields
      supports_image_input: model_provider_groups.supports_image_input,
      max_input_images: model_provider_groups.max_input_images,
      // Audio capability fields
      supports_audio_input: model_provider_groups.supports_audio_input,
      max_input_audios: model_provider_groups.max_input_audios,
      size_validation_mode: model_provider_groups.size_validation_mode,
      size_validation_max_width: model_provider_groups.size_validation_max_width,
      size_validation_max_height: model_provider_groups.size_validation_max_height,
      size_validation_multiplier: model_provider_groups.size_validation_multiplier,
      size_validation_enum: model_provider_groups.size_validation_enum,
      size_aspect_ratio_map: model_provider_groups.size_aspect_ratio_map,
      provider_count: sql<number>`COALESCE(COUNT(${platform_model_templates.id}), 0)::int`,
      total_weight: sql<number>`COALESCE(SUM(${platform_model_templates.weight}), 0)::int`,
      providers: sql<ProviderInfo[]>`
        COALESCE(
          json_agg(
            CASE WHEN ${platform_model_templates.id} IS NOT NULL THEN
              json_build_object(
                'id', ${platform_model_templates.id},
                'provider', ${platform_model_templates.provider},
                'corresponding_model_name', ${platform_model_templates.corresponding_model_name},
                'base_url', ${platform_model_templates.base_url},
                'weight', ${platform_model_templates.weight},
                'is_active', ${platform_model_templates.is_active}
              )
            ELSE NULL END
            ORDER BY ${platform_model_templates.weight} DESC
          ) FILTER (WHERE ${platform_model_templates.id} IS NOT NULL),
          '[]'::json
        )
      `,
      series: sql<string | null>`(SELECT series FROM ${platform_model_templates} WHERE group_id = ${model_provider_groups.id} AND deleted_at IS NULL LIMIT 1)`,
      icon: sql<string | null>`COALESCE(${model_provider_groups.icon}, (SELECT icon FROM ${platform_model_templates} WHERE group_id = ${model_provider_groups.id} AND deleted_at IS NULL LIMIT 1))`,
      speed: sql<number | null>`(SELECT speed FROM ${platform_model_templates} WHERE group_id = ${model_provider_groups.id} AND deleted_at IS NULL LIMIT 1)`,
      is_recommended: sql<boolean>`(SELECT is_recommended FROM ${platform_model_templates} WHERE group_id = ${model_provider_groups.id} AND deleted_at IS NULL LIMIT 1)`,
    })
    .from(model_provider_groups)
    .leftJoin(
      platform_model_templates,
      and(
        eq(platform_model_templates.group_id, model_provider_groups.id),
        isNull(platform_model_templates.deleted_at)
      )
    )
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .groupBy(model_provider_groups.id)
    .orderBy(desc(model_provider_groups.created_at))

  // Fetch health counts from Redis for all groups
  type RawModel = Omit<ModelWithProviders, 'healthy_count' | 'unhealthy_count'>
  const rawModels = result as RawModel[]
  const healthCounts = await getBulkGroupHealthCounts(rawModels.map(g => g.group_id))

  // Merge health counts into results
  let models: ModelWithProviders[] = rawModels.map(model => ({
    ...model,
    healthy_count: healthCounts.get(model.group_id)?.healthyCount ?? model.provider_count,
    unhealthy_count: healthCounts.get(model.group_id)?.unhealthyCount ?? 0,
  }))

  // Filter by search
  if (options?.search) {
    const searchLower = options.search.toLowerCase()
    models = models.filter(m =>
      m.model_name.toLowerCase().includes(searchLower) ||
      m.description?.toLowerCase().includes(searchLower)
    )
  }

  return models
}
