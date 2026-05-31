/**
 * In-Memory Routing Table with L1 Memory + L2 Redis Two-Layer Cache.
 *
 * Stage 5 final: the catalog (code in `model-catalog/`) is the *only* source
 * of truth for which model bindings exist and what their business fields
 * are. The legacy `loadFromDBAndCacheLegacy` path is gone, because the DB
 * no longer carries the business columns it used to SELECT. There is no
 * `CATALOG_READ_FALLBACK=db` escape hatch any more.
 *
 * What this module still reads from the DB:
 *   - `provider_keys`           (encrypted credentials, runtime-mutable)
 *   - `model_reroutes`          (admin-driven alias / default mapping)
 *   - `platform_model_templates` (id + code only — the FK anchor)
 *
 * Cache layers:
 *   L1: Module-level Map (60s TTL, 0ms read)
 *   L2: Redis single key (30min TTL, ~5-10ms read)
 *   L3: Catalog + the three DB reads above (~200-400ms cold)
 *
 * Vercel Serverless compatible:
 *   - Uses same module-level singleton pattern as redis.ts, drizzle.ts
 *   - Lazy TTL refresh (no setInterval — process frozen between invocations)
 *   - Cold start: eager async load during module INIT phase
 */

import { db } from "./drizzle"
import { model_reroutes, platform_model_templates } from "./schema/schema"
import { eq, isNull } from "drizzle-orm"
import { getRedis } from "./redis"
import { loadProviderKeys, type DecryptedProviderKeys } from "./provider-keys"
import type { ModelProviderGroup, PlatformModelTemplate } from "./types"
import {
  ALL_MODELS,
  listAllResolvedBindings,
} from "./model-catalog/registry"
import { projectBinding, projectModel } from "./model-catalog/projection"
import { BUILTIN_REROUTES } from "./model-catalog/builtin-reroutes"
import { DEFAULT_MODELS } from "./model-catalog/default-models"
import {
  applyBindingOverride,
  applyModelOverride,
  readBindingOverridesBulk,
  readModelOverridesBulk,
} from "./model-catalog/overrides"
import { readAllDisplay, type DisplayRow } from "./model-catalog/display"

// ============================================================================
// Types
// ============================================================================

export interface RoutingTableData {
  rerouteMap: Map<string, string>                              // source_model → final_target (pre-expanded)
  groupMap: Map<string, ModelProviderGroup>                    // model_name → group
  templatesMap: Map<string, PlatformModelTemplate[]>           // group_id → templates[]
  singleTemplateMap: Map<string, PlatformModelTemplate>        // model_name → template (no group)
  /** Provider key pool from Edge Config (decrypted). Callers resolve a key
   *  at request time via `selectKeyForProvider` from `./provider-keys`. */
  providerKeys: DecryptedProviderKeys
  loadedAt: number                                              // timestamp for TTL check
}

interface SerializedTableData {
  reroutes: [string, string][]
  groups: [string, ModelProviderGroup][]
  templates: [string, PlatformModelTemplate[]][]
  singleTemplates: [string, PlatformModelTemplate][]
  providerKeys: DecryptedProviderKeys
  loadedAt: number
}

// ============================================================================
// Constants
// ============================================================================

const L1_TTL_MS = 60_000          // Memory cache: 60 seconds
// v3: keys + pools maps replaced with `providerKeys` (DecryptedProviderKeys from
// Edge Config). Bumping the key forces all instances to re-load on deploy;
// otherwise deserialize would crash on stale v2 payloads.
const L2_REDIS_KEY = "routing:table:v3"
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

loadPromise = loadFromSource()
  .then(data => {
    tableData = data
    loadPromise = null
    if (data) {
      const totalKeys = Object.values(data.providerKeys).reduce(
        (n, entry) => n + (entry.keys?.length ?? 0),
        0,
      )
      console.log(`[ROUTING-TABLE] Initial load complete: ${data.rerouteMap.size} reroutes, ${data.groupMap.size} groups, ${totalKeys} provider keys`)
    }
    return data
  })
  .catch(err => {
    console.error("[ROUTING-TABLE] Initial load failed, callers will see null routing table:", err)
    loadPromise = null
    return null
  })

/**
 * Top-level loader. Post-Stage-5 the catalog is the only source of truth;
 * there is no DB fallback (the business columns no longer exist).
 */
async function loadFromSource(): Promise<RoutingTableData | null> {
  return loadFromCatalog()
}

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

  // Failover tiers: only the lowest-priority tier that still has a usable
  // binding is eligible. On failover the failed tier's ids land in excludeIds,
  // so the next tier becomes the new minimum → automatic escalation. `priority`
  // is decoupled from `weight` (which only distributes traffic within a tier).
  const minPriority = Math.min(...available.map(t => t.priority ?? 1))
  const tier = available.filter(t => (t.priority ?? 1) === minPriority)

  // Weighted selection within the active tier
  const weighted = tier.filter(t => t.weight > 0)
  const pool = weighted.length > 0 ? weighted : tier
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

  // L2 miss → L3 catalog (or legacy DB) bulk load
  console.log("[ROUTING-TABLE] L2 miss, loading from source...")
  return await loadFromSource()
}

// ============================================================================
// Internal: Catalog Bulk Load (primary path)
// ============================================================================

/**
 * Build the RoutingTableData from the in-process catalog, plus DB reads that
 * the catalog does NOT model:
 *   - model_reroutes     (admin-driven alias / default mapping)
 *   - platform_model_templates (id+code only — see below)
 *
 * Provider API keys come from Vercel Edge Config (`provider_keys` item),
 * loaded via `loadProviderKeys()` in `./provider-keys`. They are decrypted
 * once at cold load (Edge Config stores ciphertext) and snapshotted into
 * `RoutingTableData.providerKeys`. Callers materialize a concrete key at
 * request time via `selectKeyForProvider` — templates carry no `api_key`
 * pre-resolution anymore.
 *
 * Why we still read platform_model_templates: staging carries historical anchor
 * rows whose `id` is a random pre-uuidv5 UUID. Legacy FKs (model_usage,
 * generation_tasks) reference those ids. Routing-table must therefore emit the
 * DB-actual id, not the catalog-derived uuidv5, for any historical row. The
 * `dbIdLookup` map (code → id) plumbed into projectBinding solves this.
 *
 * Override and display overlays come from Redis (`readBindingOverridesBulk`,
 * `readModelOverridesBulk`) and from the `model_display` table
 * (`readAllDisplay`) — both batched, both pure-overlay on top of the projected
 * shape.
 */
async function loadFromCatalog(): Promise<RoutingTableData | null> {
  const totalStart = Date.now()

  try {
    console.log("[ROUTING-TABLE] Catalog load starting...")

    const allBindings = listAllResolvedBindings()
    const allCodes = allBindings.map((b) => b.code)
    const allModelNames = ALL_MODELS.map((m) => m.modelName)

    // Parallel external reads. We deliberately keep these independent — none
    // of them depends on another's result. Failures on the override / display
    // overlays are swallowed inside their helpers and fall back to empty maps.
    const queryStart = Date.now()
    const [
      reroutes,
      providerKeys,
      anchorRows,
      bindingOverrides,
      modelOverrides,
      displayMap,
    ] = await Promise.all([
      db.select({
        source: model_reroutes.source_model_name,
        target: model_reroutes.target_model_name,
      }).from(model_reroutes).where(eq(model_reroutes.is_active, true)),

      loadProviderKeys(),

      db.select({
        id: platform_model_templates.id,
        code: platform_model_templates.code,
      })
        .from(platform_model_templates)
        .where(isNull(platform_model_templates.deleted_at)),

      readBindingOverridesBulk(allCodes),
      readModelOverridesBulk(allModelNames),
      readAllDisplay().catch((err: unknown) => {
        console.error("[ROUTING-TABLE] readAllDisplay failed (using empty overlay):", err)
        return new Map<string, DisplayRow>()
      }),
    ])
    const providerKeyTotal = Object.values(providerKeys).reduce(
      (n, e) => n + (e.keys?.length ?? 0),
      0,
    )
    console.log(
      `[ROUTING-TABLE] Parallel reads done (${Date.now() - queryStart}ms): ` +
      `${reroutes.length} reroutes, ${Object.keys(providerKeys).length} provider pools (${providerKeyTotal} keys), ${anchorRows.length} anchors, ` +
      `${bindingOverrides.size} binding-overrides, ${modelOverrides.size} model-overrides, ` +
      `${displayMap.size} display rows`,
    )

    // ---- dbIdLookup: code → DB-actual id ------------------------------------
    // Historical rows keep their random UUID; catalog-only rows fall back to
    // codeToUuid(code) (via projectBinding's default). The reconciler will
    // INSERT the latter on its next pass.
    const dbIdLookup = new Map<string, string>()
    for (const row of anchorRows) {
      if (row.code) dbIdLookup.set(row.code, row.id)
    }

    // ---- Reroutes (pre-expand chains) ---------------------------------------
    // Code-defined reroutes seed the map first (retired ids + SDK default
    // aliases); admin DB reroutes overlay them so an admin can still override
    // a builtin alias if needed.
    const rawReroutes = new Map<string, string>()
    for (const [source, target] of Object.entries(DEFAULT_MODELS)) {
      rawReroutes.set(source, target)
    }
    for (const [source, target] of Object.entries(BUILTIN_REROUTES)) {
      rawReroutes.set(source, target)
    }
    for (const r of reroutes) rawReroutes.set(r.source, r.target)
    const rerouteMap = expandRerouteChains(rawReroutes)

    // ---- Groups + templates from the catalog --------------------------------
    const groupMap = new Map<string, ModelProviderGroup>()
    const templatesMap = new Map<string, PlatformModelTemplate[]>()
    const singleTemplateMap = new Map<string, PlatformModelTemplate>()
    const allTemplateIds: string[] = []

    for (const model of ALL_MODELS) {
      // Group projection + overlays
      let group = projectModel(model)
      group = applyModelOverride(group, modelOverrides.get(model.modelName))
      const groupDisplay = displayMap.get(model.modelName)
      if (groupDisplay && groupDisplay.scope === "model") {
        if (groupDisplay.description_override != null) {
          group = { ...group, description: groupDisplay.description_override }
        }
        if (groupDisplay.icon_override != null) {
          group = { ...group, icon: groupDisplay.icon_override }
        }
      }
      groupMap.set(model.modelName, group)
      const modelGloballyDisabled = modelOverrides.get(model.modelName)?.enabled === false

      // Bindings → templates
      const templatesForModel: PlatformModelTemplate[] = []
      for (const rb of allBindings) {
        if (rb.model.modelName !== model.modelName) continue
        let tpl = projectBinding(rb, dbIdLookup)
        tpl = applyBindingOverride(tpl, bindingOverrides.get(rb.code))
        // Model-level disable cascades to every binding (matches applyOverrides).
        if (modelGloballyDisabled) tpl = { ...tpl, is_active: false }
        // Display overlay at binding scope.
        const bindDisplay = displayMap.get(rb.code)
        if (bindDisplay && bindDisplay.scope === "binding") {
          if (bindDisplay.is_recommended) {
            tpl = { ...tpl, is_recommended: true }
          }
          if (bindDisplay.description_override != null) {
            tpl = { ...tpl, model_description: bindDisplay.description_override }
          }
          if (bindDisplay.icon_override != null) {
            tpl = { ...tpl, icon: bindDisplay.icon_override }
          }
        }
        // template.api_key stays null on cold load — callers resolve at
        // request time via selectKeyForProvider(provider, excludeSet).
        // Drop is_active=false rows from the active routing table (parity with
        // legacy SELECT WHERE is_active = true).
        if (tpl.is_active) {
          templatesForModel.push(tpl)
          allTemplateIds.push(tpl.id)
        }
      }

      if (templatesForModel.length === 0) continue
      // Catalog always has a group_id (modelNameToUuid). Use the projected
      // group's id as the templatesMap key — that's what `getRouteForModel`
      // expects (it looks up by group.id).
      templatesMap.set(group.id, templatesForModel)
      // Pre-fill singleTemplateMap for models with exactly one provider, so
      // legacy callers that fall through to `getSingleTemplate` keep working.
      // (Multi-provider models would have been picked up via groupMap above.)
      if (templatesForModel.length === 1) {
        singleTemplateMap.set(model.modelName, templatesForModel[0])
      }
    }

    // ---- Health sync (Redis MGET) -------------------------------------------
    await syncHealthFromRedis(allTemplateIds)

    const data: RoutingTableData = {
      rerouteMap,
      groupMap,
      templatesMap,
      singleTemplateMap,
      providerKeys,
      loadedAt: Date.now(),
    }

    console.log(`[ROUTING-TABLE] Catalog load completed (${Date.now() - totalStart}ms)`)

    // Async write to L2 Redis (don't block return)
    void writeL2Cache(data)

    return data
  } catch (err) {
    console.error(`[ROUTING-TABLE] Catalog load failed (${Date.now() - totalStart}ms):`, err)
    return null
  }
}

async function syncHealthFromRedis(templateIds: readonly string[]): Promise<void> {
  if (templateIds.length === 0) return
  try {
    const healthStart = Date.now()
    console.log("[ROUTING-TABLE] Syncing health state from Redis...")
    const redis = getRedis()
    const healthKeys = templateIds.map((id) => `provider:health:${id}:failures`)
    const values = await redis.mget(...healthKeys)
    templateIds.forEach((id, idx) => {
      const val = values[idx]
      if (val) healthMap.set(id, parseInt(val as string, 10))
    })
    console.log(`[ROUTING-TABLE] Health sync completed (${Date.now() - healthStart}ms): ${healthMap.size} entries`)
  } catch (err: unknown) {
    console.error("[ROUTING-TABLE] Health sync from Redis failed (non-fatal):", err)
  }
}

async function writeL2Cache(data: RoutingTableData): Promise<void> {
  try {
    const redisWriteStart = Date.now()
    console.log("[ROUTING-TABLE] Writing to L2 Redis cache...")
    const redis = getRedis()
    const serialized = serializeTableData(data)
    await redis.set(L2_REDIS_KEY, JSON.stringify(serialized), "EX", L2_TTL_S)
    console.log(`[ROUTING-TABLE] L2 Redis write completed (${Date.now() - redisWriteStart}ms)`)
  } catch (err) {
    console.error("[ROUTING-TABLE] L2 Redis write failed:", err)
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
    providerKeys: data.providerKeys,
    loadedAt: data.loadedAt,
  }
}

function deserializeTableData(obj: SerializedTableData): RoutingTableData {
  return {
    rerouteMap: new Map(obj.reroutes),
    groupMap: new Map(obj.groups),
    templatesMap: new Map(obj.templates),
    singleTemplateMap: new Map(obj.singleTemplates),
    providerKeys: obj.providerKeys ?? {},
    loadedAt: Date.now(), // Reset TTL on deserialization
  }
}
