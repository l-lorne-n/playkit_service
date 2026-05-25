/**
 * Model Provider Groups — Stage 5 slim.
 *
 * Post-Stage-5 there is no `model_provider_groups` table; grouping is
 * implicit in the catalog (`packages/db/src/model-catalog/`). The bulk of
 * this file used to be CRUD against that table; all of those entry points
 * are gone now that admin model management lives in the Stage 4 PR + Redis
 * overrides flow.
 *
 * What remains:
 *   - Routing-table-backed reads (`getProviderGroup`, `getGroupTemplates`,
 *     `selectProviderByWeight`, `resolveModelWithProviderSelection`)
 *   - Health tracking (Redis only — no DB columns)
 *   - Cache invalidation helper (`invalidateGroupCache`)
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
import { ModelProviderGroup, PlatformModelTemplate, ProviderSelectionResult } from "../types"
import { getRedis } from "../redis"
import { decryptApiKey } from "../encryption"
import { resolveKeyReference } from "./key-vault"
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
// Provider health tracking (failure counts, last_failure timestamp, EMA
// latency) lives in Redis. Stage-5 leaves it untouched — it's not catalog
// data, it's runtime telemetry.
// ============================================================================

const PROVIDER_HEALTH_PREFIX = "provider:health"
const HEALTH_TTL = 3600 // 1 hour
const MAX_CONSECUTIVE_FAILURES = 5 // Threshold for unhealthy provider

export function getProviderHealthKey(templateId: string, field: string): string {
  return `${PROVIDER_HEALTH_PREFIX}:${templateId}:${field}`
}

// ============================================================================
// Provider Health Tracking (Redis)
// ============================================================================

/** Record provider failure in Redis */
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

/** Record provider success in Redis (clears failure count) */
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

/** Async (fire-and-forget) version of recordProviderFailure */
export function recordProviderFailureAsync(templateId: string): void {
  after(async () => {
    await recordProviderFailure(templateId)
  })
}

/** Async (fire-and-forget) version of recordProviderSuccess */
export function recordProviderSuccessAsync(templateId: string, latencyMs: number): void {
  after(async () => {
    await recordProviderSuccess(templateId, latencyMs)
  })
}

/** Get current failure count for a provider */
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

/** Get full health info for a provider */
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

/** Manually reset provider health status (clear all failure data) */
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

/** Reset health status for all providers in a group */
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
 * Get bulk health status for multiple providers using Redis MGET.
 * Returns a Map of templateId -> failure count.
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

// ============================================================================
// Group / template reads (routing-table backed)
// ============================================================================

/**
 * Get provider group by model name.
 *
 * Data source: routing-table (in-memory groupMap, projected from the catalog).
 * Returns null if the model name is not in the catalog or routing-table is
 * unavailable.
 */
export async function getProviderGroup(modelName: string): Promise<ModelProviderGroup | null> {
  const table = await getRoutingTable()
  if (!table) {
    console.warn("[MODEL-GROUPS] Routing table unavailable in getProviderGroup")
    return null
  }
  return table.groupMap.get(modelName) ?? null
}

/**
 * Get all templates in a group.
 *
 * Data source: routing-table (in-memory templatesMap). Already filtered to
 * active+non-deleted, returned sorted by weight DESC to match legacy.
 */
export async function getGroupTemplates(groupId: string): Promise<PlatformModelTemplate[]> {
  const table = await getRoutingTable()
  if (!table) {
    console.warn("[MODEL-GROUPS] Routing table unavailable in getGroupTemplates")
    return []
  }
  const list = table.templatesMap.get(groupId) ?? []
  return [...list].sort((a, b) => b.weight - a.weight)
}

/**
 * Invalidate group cache. Post-Stage-5 the only cache layer to invalidate is
 * the routing-table (L1 + L2). External callers (e.g. test runners) still
 * import this symbol, so the entry point is preserved.
 */
export async function invalidateGroupCache(_groupId: string, _modelName: string): Promise<void> {
  const { invalidateRoutingTable } = await import("../routing-table")
  await invalidateRoutingTable()
}

/**
 * Resolve API key for a template (returns a copy with `api_key` /
 * `api_key_id` / `api_key_pool` filled in).
 *
 *   - `key_reference = "provider:keyName"` → look up the exact key
 *   - `key_reference = "provider:*"`       → pool ref; returns an
 *     initial-pick (failover-wrapper will rotate per-attempt)
 *   - inline `api_key` (legacy ciphertext) → decrypts and returns
 *
 * Used by chat-core / failover-wrapper. Does NOT touch the DB beyond what
 * `resolveKeyReference` already does (which reads `provider_keys`).
 */
export async function resolveTemplateApiKey(
  template: PlatformModelTemplate,
): Promise<PlatformModelTemplate> {
  if (template.key_reference) {
    const resolved = await resolveKeyReference(template.key_reference)
    return {
      ...template,
      api_key: resolved.apiKey,
      api_key_id: resolved.keyId,
      api_key_pool: resolved.pool,
    }
  }
  if (template.api_key) {
    const decryptedKey = await decryptApiKey(template.api_key)
    return { ...template, api_key: decryptedKey }
  }
  return template
}

// ============================================================================
// Provider selection (used by chat-core failover wrapper)
// ============================================================================

/**
 * Select a provider using weighted random selection.
 *
 * Weight semantics:
 *   - 0: only used for failover (not selected in normal weighted selection)
 *   - 1-100: proportional weight for random selection
 *
 * Health filtering uses the same Redis-backed failure counter as the
 * in-memory routing-table selector; the two converge on the same provider
 * choice given identical state.
 */
export async function selectProviderByWeight(
  templates: PlatformModelTemplate[],
  excludeIds: string[] = []
): Promise<PlatformModelTemplate | null> {
  let available = templates.filter((t) => !excludeIds.includes(t.id))

  if (available.length === 0) return null

  // Filter healthy providers via bulk Redis lookup
  const healthMap = await getBulkProviderHealth(available.map((t) => t.id))
  const healthy = available.filter((t) => (healthMap.get(t.id) ?? 0) < MAX_CONSECUTIVE_FAILURES)
  available = healthy.length > 0 ? healthy : available

  if (available.length === 0) return null

  // First pass: select from templates with weight > 0
  const weightedTemplates = available.filter((t) => t.weight > 0)

  if (weightedTemplates.length > 0) {
    const totalWeight = weightedTemplates.reduce((sum, t) => sum + t.weight, 0)
    if (totalWeight > 0) {
      let random = Math.random() * totalWeight
      for (const template of weightedTemplates) {
        random -= template.weight
        if (random <= 0) return template
      }
      return weightedTemplates[0]
    }
  }

  return available[0]
}

// ============================================================================
// Model Resolution with Provider Selection
// ============================================================================

/**
 * Resolve model name and select a provider.
 *
 * Pure in-memory routing-table read; if routing-table is unavailable (cold
 * start race, Redis offline, etc.) returns null and the caller is expected
 * to surface a model-resolution failure.
 */
export async function resolveModelWithProviderSelection(
  modelName: string,
  excludeIds: string[] = []
): Promise<ProviderSelectionResult | null> {
  const resolveStart = Date.now()

  const table = await getRoutingTable()
  if (!table) {
    console.warn("[MODEL-RESOLVE] Routing table unavailable")
    return null
  }

  // 1. Reroute (memory Map)
  const finalModelName = rtResolveReroute(table, modelName)

  // 2+3. Group + Templates (memory Map)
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
    return null
  }

  // 5. API key resolution (pre-decrypted for exact refs, deferred for pool refs)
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

  return {
    template,
    group: route.group,
    alternatives: alternativeTemplates,
    selectionReason,
    attemptIndex: excludeIds.length,
  }
}
