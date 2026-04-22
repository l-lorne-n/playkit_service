/**
 * In-Memory Routing Table with L1 Memory + L2 Redis Two-Layer Cache
 *
 * Eliminates per-request serial DB/Redis round trips for model resolution.
 * On warm instances, model resolution is pure in-memory Map lookup (0ms).
 *
 * Cache layers:
 *   L1: Module-level Map (60s TTL, 0ms read)
 *   L2: Redis single key (5min TTL, ~5-10ms read)
 *   L3: DB bulk load (4 parallel queries, ~200-400ms)
 *
 * Vercel Serverless compatible:
 *   - Uses same module-level singleton pattern as redis.ts, drizzle.ts
 *   - Lazy TTL refresh (no setInterval — process frozen between invocations)
 *   - Cold start: eager async load during module INIT phase
 */

import { db } from "./drizzle"
import { model_reroutes, model_provider_groups, platform_model_templates, provider_keys } from "./schema/schema"
import { eq, and, isNull } from "drizzle-orm"
import { decryptApiKey } from "./encryption"
import { getRedis } from "./redis"
import type { ModelProviderGroup, PlatformModelTemplate } from "./types"

// ============================================================================
// Types
// ============================================================================

export interface DecryptedKeyEntry {
  apiKey: string
  keyId: string
}

export interface PoolKeyEntry {
  keyId: string
  apiKey: string
  consecutive_errors: number
  usage_count: number
}

export interface RoutingTableData {
  rerouteMap: Map<string, string>                              // source_model → final_target (pre-expanded)
  groupMap: Map<string, ModelProviderGroup>                    // model_name → group
  templatesMap: Map<string, PlatformModelTemplate[]>           // group_id → templates[]
  singleTemplateMap: Map<string, PlatformModelTemplate>        // model_name → template (no group)
  decryptedKeysMap: Map<string, DecryptedKeyEntry>             // "provider:key_name" → {apiKey, keyId}
  poolMap: Map<string, PoolKeyEntry[]>                         // provider → sorted active keys (lowest consecutive_errors first)
  loadedAt: number                                              // timestamp for TTL check
}

interface SerializedTableData {
  reroutes: [string, string][]
  groups: [string, ModelProviderGroup][]
  templates: [string, PlatformModelTemplate[]][]
  singleTemplates: [string, PlatformModelTemplate][]
  keys: [string, DecryptedKeyEntry][]
  pools: [string, PoolKeyEntry[]][]
  loadedAt: number
}

// ============================================================================
// Constants
// ============================================================================

const L1_TTL_MS = 60_000          // Memory cache: 60 seconds
// v2: shape of decryptedKeysMap changed to carry keyId + added poolMap. Bumping the key
// forces all instances to re-load from DB on deploy; otherwise deserialize would crash.
const L2_REDIS_KEY = "routing:table:v2"
const L2_TTL_S = 1800             // Redis cache: 30 minutes (admin CRUD triggers invalidation)
const MAX_CONSECUTIVE_FAILURES = 5

// ============================================================================
// Module-level state (same pattern as redis.ts:23, drizzle.ts:9)
// ============================================================================

let tableData: RoutingTableData | null = null
let loadPromise: Promise<RoutingTableData | null> | null = null

// Health tracking: in-memory for zero-latency reads, synced to Redis async
const healthMap = new Map<string, number>()

// ============================================================================
// Cold start: eager async load during Vercel INIT phase
// ============================================================================

loadPromise = loadFromDBAndCache()
  .then(data => {
    tableData = data
    loadPromise = null
    if (data) {
      console.log(`[ROUTING-TABLE] Initial load complete: ${data.rerouteMap.size} reroutes, ${data.groupMap.size} groups, ${data.decryptedKeysMap.size} keys`)
    }
    return data
  })
  .catch(err => {
    console.error("[ROUTING-TABLE] Initial load failed, will fallback to DB queries:", err)
    loadPromise = null
    return null
  })

// ============================================================================
// Public API: Cache Access
// ============================================================================

/**
 * Get routing table with L1 → L2 → L3 layered cache + lazy TTL refresh.
 * Returns null if all layers fail (caller should fallback to legacy DB queries).
 */
export async function getRoutingTable(): Promise<RoutingTableData | null> {
  // L1: Memory hit and fresh → 0ms
  if (tableData && (Date.now() - tableData.loadedAt < L1_TTL_MS)) {
    return tableData
  }

  // First request on cold start: await initial load
  if (loadPromise) {
    await loadPromise
    if (tableData) return tableData
  }

  // L1 expired or empty → refresh from L2/L3
  // Use loadPromise to prevent concurrent refresh from parallel requests
  if (!loadPromise) {
    loadPromise = refreshFromL2OrL3()
      .then(data => {
        if (data) tableData = data
        loadPromise = null
        return data
      })
      .catch(err => {
        console.error("[ROUTING-TABLE] Refresh failed:", err)
        loadPromise = null
        return null
      })
  }

  await loadPromise

  // Even if refresh failed, return stale data if still in memory (stale > nothing)
  return tableData
}

/**
 * Invalidate both L1 and L2 cache. Called by admin CRUD operations.
 * Next request will trigger a fresh load from DB.
 */
export async function invalidateRoutingTable(): Promise<void> {
  console.log("[ROUTING-TABLE] Invalidating L1 + L2 cache")

  // Invalidate L2 Redis
  try {
    const startTime = Date.now()
    console.log("[ROUTING-TABLE] Deleting L2 Redis key...")
    const redis = getRedis()
    await redis.del(L2_REDIS_KEY)
    console.log(`[ROUTING-TABLE] L2 Redis key deleted (${Date.now() - startTime}ms)`)
  } catch (err) {
    console.error("[ROUTING-TABLE] Failed to invalidate L2 Redis:", err)
  }

  // Mark L1 as expired (next request triggers refresh)
  if (tableData) {
    tableData = { ...tableData, loadedAt: 0 }
  }
}

// ============================================================================
// Public API: In-Memory Lookups (0ms, no network)
// ============================================================================

/** Resolve reroute chain: pure memory Map lookup */
export function resolveReroute(data: RoutingTableData, modelName: string): string {
  return data.rerouteMap.get(modelName) ?? modelName
}

/** Find group + templates for a model name */
export function getRouteForModel(data: RoutingTableData, modelName: string): { group: ModelProviderGroup; templates: PlatformModelTemplate[] } | null {
  const group = data.groupMap.get(modelName)
  if (!group) return null
  const templates = data.templatesMap.get(group.id) ?? []
  return { group, templates }
}

/** Find single template (no group) for a model name */
export function getSingleTemplate(data: RoutingTableData, modelName: string): PlatformModelTemplate | null {
  return data.singleTemplateMap.get(modelName) ?? null
}

/** Get pre-decrypted API key + keyId by exact key_reference (e.g. "openai:primary").
 *  Returns null for pool references ("provider:*") — use getPoolKeyForProvider instead. */
export function getDecryptedKey(data: RoutingTableData, keyRef: string): DecryptedKeyEntry | null {
  return data.decryptedKeysMap.get(keyRef) ?? null
}

/** Pool mode: pick next lowest-consecutive_errors active key for a provider, skipping ids in excluded.
 *  Snapshot can lag up to L1_TTL_MS (60s) behind DB truth; acceptable for advisory rotation. */
export function getPoolKeyForProvider(
  data: RoutingTableData,
  provider: string,
  excludedKeyIds: string[] = []
): PoolKeyEntry | null {
  const pool = data.poolMap.get(provider)
  if (!pool || pool.length === 0) return null
  const picked = pool.find(k => !excludedKeyIds.includes(k.keyId))
  return picked ?? null
}

/** Weighted random provider selection (pure in-memory) */
export function selectProvider(
  templates: PlatformModelTemplate[],
  excludeIds: string[] = []
): PlatformModelTemplate | null {
  // Filter excluded
  let available = templates.filter(t => !excludeIds.includes(t.id))
  if (available.length === 0) return null

  // Filter healthy (from in-memory healthMap)
  const healthy = available.filter(t => getHealthFailures(t.id) < MAX_CONSECUTIVE_FAILURES)
  available = healthy.length > 0 ? healthy : available
  if (available.length === 0) return null

  // Weighted selection
  const weighted = available.filter(t => t.weight > 0)
  const pool = weighted.length > 0 ? weighted : available
  const totalWeight = pool.reduce((sum, t) => sum + t.weight, 0)

  if (totalWeight > 0) {
    let rand = Math.random() * totalWeight
    for (const t of pool) {
      rand -= t.weight
      if (rand <= 0) return t
    }
  }

  return pool[0]
}

// ============================================================================
// Public API: Health Tracking (in-memory + async Redis sync)
// ============================================================================

const HEALTH_MAP_MAX = 1000

/** Update health in memory (called by recordProviderFailure/Success) */
export function updateHealthInMemory(templateId: string, failures: number): void {
  if (healthMap.size >= HEALTH_MAP_MAX && !healthMap.has(templateId)) {
    const keys = Array.from(healthMap.keys())
    const toEvict = Math.floor(keys.length * 0.25)
    for (let i = 0; i < toEvict; i++) {
      healthMap.delete(keys[i])
    }
  }
  healthMap.set(templateId, failures)
}

/** Get failure count from memory */
export function getHealthFailures(templateId: string): number {
  return healthMap.get(templateId) ?? 0
}

// ============================================================================
// Internal: L2 Redis → L3 DB layered refresh
// ============================================================================

async function refreshFromL2OrL3(): Promise<RoutingTableData | null> {
  // Try L2 Redis first
  try {
    const startTime = Date.now()
    console.log("[ROUTING-TABLE] Checking L2 Redis cache...")
    const redis = getRedis()
    const cached = await redis.get(L2_REDIS_KEY)
    console.log(`[ROUTING-TABLE] L2 Redis GET completed (${Date.now() - startTime}ms), hit=${!!cached}`)

    if (cached) {
      const data = deserializeTableData(JSON.parse(cached))
      console.log(`[ROUTING-TABLE] L2 Redis hit, refreshed L1 memory`)
      return data
    }
  } catch (err) {
    console.error("[ROUTING-TABLE] L2 Redis read failed:", err)
  }

  // L2 miss → L3 DB bulk load
  console.log("[ROUTING-TABLE] L2 miss, loading from DB...")
  return await loadFromDBAndCache()
}

// ============================================================================
// Internal: DB Bulk Load
// ============================================================================

async function loadFromDBAndCache(): Promise<RoutingTableData | null> {
  const totalStart = Date.now()

  try {
    // 4 parallel DB queries
    console.log("[ROUTING-TABLE] Starting 4 parallel DB queries...")

    const queryStart = Date.now()
    const [reroutes, groups, templates, keys] = await Promise.all([
      db.select({
        source: model_reroutes.source_model_name,
        target: model_reroutes.target_model_name,
      }).from(model_reroutes).where(eq(model_reroutes.is_active, true)),

      db.select().from(model_provider_groups).where(
        isNull(model_provider_groups.deleted_at)
      ),

      db.select().from(platform_model_templates).where(
        and(eq(platform_model_templates.is_active, true), isNull(platform_model_templates.deleted_at))
      ),

      db.select({
        id: provider_keys.id,
        provider: provider_keys.provider,
        key_name: provider_keys.key_name,
        encrypted_api_key: provider_keys.encrypted_api_key,
        consecutive_errors: provider_keys.consecutive_errors,
        usage_count: provider_keys.usage_count,
      }).from(provider_keys).where(eq(provider_keys.is_active, true)),
    ])
    console.log(`[ROUTING-TABLE] 4 parallel DB queries completed (${Date.now() - queryStart}ms): ${reroutes.length} reroutes, ${groups.length} groups, ${templates.length} templates, ${keys.length} keys`)

    // Build reroute map (pre-expand chains)
    const rawReroutes = new Map<string, string>()
    for (const r of reroutes) {
      rawReroutes.set(r.source, r.target)
    }
    const rerouteMap = expandRerouteChains(rawReroutes)

    // Build group map
    const groupMap = new Map<string, ModelProviderGroup>()
    for (const g of groups) {
      groupMap.set(g.model_name, g as ModelProviderGroup)
    }

    // Build templates map (by group_id) + single template map
    const templatesMap = new Map<string, PlatformModelTemplate[]>()
    const singleTemplateMap = new Map<string, PlatformModelTemplate>()
    for (const t of templates) {
      const tmpl = t as PlatformModelTemplate
      if (tmpl.group_id) {
        const list = templatesMap.get(tmpl.group_id) ?? []
        list.push(tmpl)
        templatesMap.set(tmpl.group_id, list)
      } else {
        singleTemplateMap.set(tmpl.model_name, tmpl)
      }
    }

    // Bulk decrypt API keys + build pool index
    const decryptStart = Date.now()
    console.log(`[ROUTING-TABLE] Decrypting ${keys.length} API keys...`)
    const decryptedKeysMap = new Map<string, DecryptedKeyEntry>()
    const poolBuckets = new Map<string, PoolKeyEntry[]>()
    await Promise.all(
      keys.map(async (k: { id: string; provider: string; key_name: string; encrypted_api_key: string; consecutive_errors: number | null; usage_count: number | null }) => {
        try {
          const ref = `${k.provider}:${k.key_name}`
          const apiKey = await decryptApiKey(k.encrypted_api_key)
          decryptedKeysMap.set(ref, { apiKey, keyId: k.id })
          const entry: PoolKeyEntry = {
            keyId: k.id,
            apiKey,
            consecutive_errors: k.consecutive_errors ?? 0,
            usage_count: k.usage_count ?? 0,
          }
          const bucket = poolBuckets.get(k.provider) ?? []
          bucket.push(entry)
          poolBuckets.set(k.provider, bucket)
        } catch (err: unknown) {
          console.error(`[ROUTING-TABLE] Failed to decrypt key ${k.provider}:${k.key_name}:`, err)
        }
      })
    )
    // Sort each provider's pool by (consecutive_errors ASC, usage_count ASC) — mirrors getActiveProviderKeys ordering
    const poolMap = new Map<string, PoolKeyEntry[]>()
    for (const [provider, bucket] of poolBuckets) {
      bucket.sort((a, b) => {
        if (a.consecutive_errors !== b.consecutive_errors) return a.consecutive_errors - b.consecutive_errors
        return a.usage_count - b.usage_count
      })
      poolMap.set(provider, bucket)
    }
    console.log(`[ROUTING-TABLE] Key decryption completed (${Date.now() - decryptStart}ms): ${decryptedKeysMap.size}/${keys.length} succeeded, ${poolMap.size} provider pools`)

    // Sync health state from Redis
    try {
      const healthStart = Date.now()
      console.log("[ROUTING-TABLE] Syncing health state from Redis...")
      const redis = getRedis()
      const allTemplateIds: string[] = templates.map((t: { id: string }) => t.id)
      if (allTemplateIds.length > 0) {
        const healthKeys = allTemplateIds.map((id: string) => `provider:health:${id}:failures`)
        const values = await redis.mget(...healthKeys)
        allTemplateIds.forEach((id: string, idx: number) => {
          const val = values[idx]
          if (val) healthMap.set(id, parseInt(val as string, 10))
        })
      }
      console.log(`[ROUTING-TABLE] Health sync completed (${Date.now() - healthStart}ms): ${healthMap.size} entries`)
    } catch (err: unknown) {
      console.error("[ROUTING-TABLE] Health sync from Redis failed (non-fatal):", err)
    }

    const data: RoutingTableData = {
      rerouteMap, groupMap, templatesMap, singleTemplateMap, decryptedKeysMap, poolMap,
      loadedAt: Date.now(),
    }

    console.log(`[ROUTING-TABLE] Full DB load completed (${Date.now() - totalStart}ms)`)

    // Async write to L2 Redis (don't block return)
    try {
      const redisWriteStart = Date.now()
      console.log("[ROUTING-TABLE] Writing to L2 Redis cache...")
      const redis = getRedis()
      const serialized = serializeTableData(data)
      redis.set(L2_REDIS_KEY, JSON.stringify(serialized), "EX", L2_TTL_S)
        .then(() => console.log(`[ROUTING-TABLE] L2 Redis write completed (${Date.now() - redisWriteStart}ms)`))
        .catch((err: unknown) => console.error("[ROUTING-TABLE] L2 Redis write failed:", err))
    } catch (err) {
      console.error("[ROUTING-TABLE] Failed to initiate L2 Redis write:", err)
    }

    return data
  } catch (err) {
    console.error(`[ROUTING-TABLE] DB bulk load failed (${Date.now() - totalStart}ms):`, err)
    return null
  }
}

// ============================================================================
// Internal: Reroute Chain Expansion
// ============================================================================

/** Pre-expand reroute chains at load time: A→B→C becomes A→C, B→C */
function expandRerouteChains(raw: Map<string, string>): Map<string, string> {
  const result = new Map<string, string>()
  for (const [source] of raw) {
    let current = source
    const visited = new Set<string>()
    while (raw.has(current) && !visited.has(current)) {
      visited.add(current)
      current = raw.get(current)!
    }
    result.set(source, current)
  }
  return result
}

// ============================================================================
// Internal: Serialization (Map ↔ JSON for Redis storage)
// ============================================================================

function serializeTableData(data: RoutingTableData): SerializedTableData {
  return {
    reroutes: Array.from(data.rerouteMap.entries()),
    groups: Array.from(data.groupMap.entries()),
    templates: Array.from(data.templatesMap.entries()),
    singleTemplates: Array.from(data.singleTemplateMap.entries()),
    keys: Array.from(data.decryptedKeysMap.entries()),
    pools: Array.from(data.poolMap.entries()),
    loadedAt: data.loadedAt,
  }
}

function deserializeTableData(obj: SerializedTableData): RoutingTableData {
  return {
    rerouteMap: new Map(obj.reroutes),
    groupMap: new Map(obj.groups),
    templatesMap: new Map(obj.templates),
    singleTemplateMap: new Map(obj.singleTemplates),
    decryptedKeysMap: new Map(obj.keys),
    poolMap: new Map(obj.pools ?? []),
    loadedAt: Date.now(), // Reset TTL on deserialization
  }
}
