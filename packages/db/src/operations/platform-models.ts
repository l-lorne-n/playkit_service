/**
 * Platform model template reads — Stage 5 slim.
 *
 * Post-Stage-5 there are no business columns in `platform_model_templates`;
 * the table is an FK anchor only. All "template" reads now flow through
 * routing-table (catalog-projected, in-memory). Mutating helpers
 * (create/update/delete/test) are gone — admin model management lives in
 * the Stage 4 PR + Redis overrides flow.
 *
 * What remains:
 *   - `getActiveTemplateByModel` / `getActiveTemplates` /
 *     `getActivePlatformModelTemplates` / `getRecommendedTemplates`
 *     — routing-table reads with API key resolution
 *   - `resolvePlatformTemplateApiKey` — operates on an in-memory template
 *     shape; used by dashboard test link, billing utilities
 *   - `extractPriceFields` / `buildPriceUpdateFields` — pure helpers used by
 *     billing-utils across api/dashboard/microbackend/player apps
 */
import { PlatformModelTemplate } from "../types"
import { decryptApiKey } from "../encryption"
import { resolveKeyReference } from "./key-vault"
import {
  getRoutingTable,
  resolveReroute as rtResolveReroute,
  getRouteForModel as rtGetRouteForModel,
  getSingleTemplate as rtGetSingleTemplate,
  getDecryptedKey as rtGetDecryptedKey,
} from "../routing-table"
import * as Sentry from "@sentry/nextjs"

/**
 * Collect every active template currently held by the routing table.
 *
 * Routing-table holds active+non-deleted templates split into:
 *   - templatesMap (group_id → templates[])
 *   - singleTemplateMap (model_name → template)
 *
 * Callers expect a flat list across both buckets.
 */
function collectAllActiveTemplates(
  table: NonNullable<Awaited<ReturnType<typeof getRoutingTable>>>,
): PlatformModelTemplate[] {
  const out: PlatformModelTemplate[] = []
  for (const list of table.templatesMap.values()) {
    for (const t of list) {
      out.push(t)
    }
  }
  for (const t of table.singleTemplateMap.values()) {
    out.push(t)
  }
  return out
}

/**
 * Numeric coercion shared by all routing-table-sourced read paths so legacy
 * callers continue to see `Number(...)` price fields, never the drizzle
 * `numeric → string` representation that catalog projection happens to use.
 */
function normalizePriceFields<T extends PlatformModelTemplate>(t: T): T {
  return {
    ...t,
    usd_cost_per_call: Number(t.usd_cost_per_call ?? 0),
    input_cost_usd_per_mtok: Number(t.input_cost_usd_per_mtok ?? 0),
    output_cost_usd_per_mtok: Number(t.output_cost_usd_per_mtok ?? 0),
  }
}

/**
 * Get the active template for a model (with reroute resolution + API key).
 *
 * Data source: routing-table. Returns null if the routing table is
 * unavailable or no template is registered for the (post-reroute) model
 * name. Post-Stage-5 there is no DB fallback because the DB no longer
 * stores the columns this projection needs.
 */
export async function getActiveTemplateByModel(
  modelName: string
): Promise<PlatformModelTemplate | null> {
  try {
    const table = await getRoutingTable()
    if (!table) {
      console.warn("[TEMPLATE] Routing table unavailable in getActiveTemplateByModel")
      return null
    }

    // 1. Reroute via pre-expanded chain (memory Map)
    const finalModelName = rtResolveReroute(table, modelName)

    // 2. Group lookup → pick first active template, else single-template fallback
    const route = rtGetRouteForModel(table, finalModelName)
    let picked: PlatformModelTemplate | null = null
    if (route) {
      picked = route.templates.find((t) => t.is_active) ?? null
    }
    if (!picked) {
      picked = rtGetSingleTemplate(table, finalModelName)
    }

    if (!picked) {
      console.warn(`[TEMPLATE] No active template found for model: ${finalModelName}`)
      return null
    }

    // 3. Resolve API key. Routing-table pre-decrypts exact key refs; pool
    //    refs ("provider:*") still need per-call resolution via key-vault
    //    (failover-wrapper takes over there).
    const template = normalizePriceFields(picked)
    const keyRef = template.key_reference ?? ""
    const isPool = keyRef.endsWith(":*")

    if (keyRef) {
      if (isPool) {
        const resolved = await resolveKeyReference(keyRef)
        template.api_key = resolved.apiKey
        template.api_key_id = resolved.keyId
        template.api_key_pool = resolved.pool
      } else {
        const entry = rtGetDecryptedKey(table, keyRef)
        if (entry) {
          template.api_key = entry.apiKey
          template.api_key_id = entry.keyId
          template.api_key_pool = false
        } else {
          // Routing table doesn't have the decrypted key (rare — possibly
          // stale L2 cache). Resolve via key-vault directly.
          const resolved = await resolveKeyReference(keyRef)
          template.api_key = resolved.apiKey
          template.api_key_id = resolved.keyId
          template.api_key_pool = resolved.pool
        }
      }
    } else if (template.api_key) {
      // Legacy inline ciphertext (Stage-2 migration 0012 should have purged
      // these; left as a safety net during the rollout window).
      template.api_key = await decryptApiKey(template.api_key)
    }

    return template
  } catch (error) {
    console.error('[TEMPLATE] Error getting active template:', error)
    Sentry.captureException(error, {
      tags: { operation: 'get_active_template_by_model' },
      extra: { modelName }
    })
    return null
  }
}

/**
 * Get all active templates (used by the dashboard AI Studio bootstrap).
 *
 * Data source: routing-table.
 */
export async function getActiveTemplates(
  modelType?: 'text' | 'image' | 'transcription' | '3d'
): Promise<PlatformModelTemplate[]> {
  const table = await getRoutingTable()
  if (!table) {
    console.warn("[TEMPLATE] Routing table unavailable in getActiveTemplates")
    return []
  }

  let all = collectAllActiveTemplates(table)
  if (modelType) {
    all = all.filter((t) => t.model_type === modelType)
  }
  // Match legacy ordering: created_at DESC. created_at may be null for
  // catalog-projected rows; treat nulls as oldest so real rows sort first.
  all.sort((a, b) => {
    const ta = a.created_at ? new Date(a.created_at).getTime() : 0
    const tb = b.created_at ? new Date(b.created_at).getTime() : 0
    return tb - ta
  })
  return all.map(normalizePriceFields)
}

/**
 * Active platform templates — same data as getActiveTemplates() without the
 * modelType filter. Kept as a separate symbol for callers wired to the
 * legacy name.
 */
export async function getActivePlatformModelTemplates(): Promise<PlatformModelTemplate[]> {
  return getActiveTemplates()
}

/**
 * Get recommended templates (public projection — no provider/base_url).
 *
 * Data source: routing-table. The `is_recommended` flag is set by
 * projectBinding via the model_display overlay (Stage 4) and the catalog's
 * own display flag.
 */
export async function getRecommendedTemplates(
  modelType?: 'text' | 'image' | 'transcription' | '3d'
): Promise<Partial<PlatformModelTemplate>[]> {
  const table = await getRoutingTable()
  if (!table) {
    console.warn("[TEMPLATE] Routing table unavailable in getRecommendedTemplates")
    return []
  }

  // Public projection: same subset of fields the legacy SELECT exposed.
  const projectPublic = (t: PlatformModelTemplate): Partial<PlatformModelTemplate> => ({
    id: t.id,
    model_name: t.model_name,
    model_type: t.model_type,
    model_description: t.model_description,
    series: t.series,
    icon: t.icon,
    billing_enabled: t.billing_enabled,
    billing_mode: t.billing_mode,
    usd_cost_per_call: Number(t.usd_cost_per_call ?? 0),
    input_cost_usd_per_mtok: Number(t.input_cost_usd_per_mtok ?? 0),
    output_cost_usd_per_mtok: Number(t.output_cost_usd_per_mtok ?? 0),
    is_recommended: t.is_recommended,
    is_active: t.is_active,
    created_at: t.created_at,
    updated_at: t.updated_at,
  })

  let all = collectAllActiveTemplates(table).filter((t) => t.is_recommended === true)
  if (modelType) {
    all = all.filter((t) => t.model_type === modelType)
  }
  // Legacy ordering: model_name ASC.
  all.sort((a, b) => a.model_name.localeCompare(b.model_name))
  return all.map(projectPublic)
}

/**
 * Resolve API key for an in-memory template shape (key_reference → vault,
 * else legacy inline ciphertext via decryptApiKey).
 *
 * This function does NOT touch the DB — it consumes the projected template
 * shape produced by routing-table. Used by the dashboard "test template"
 * link and a couple of billing utility paths.
 */
export async function resolvePlatformTemplateApiKey(template: PlatformModelTemplate): Promise<string> {
  try {
    if (template.key_reference) {
      const resolved = await resolveKeyReference(template.key_reference, "template_resolve")
      return resolved.apiKey
    } else if (template.api_key) {
      return await decryptApiKey(template.api_key)
    } else {
      throw new Error("Template has neither key_reference nor api_key")
    }
  } catch (error) {
    console.error(`Failed to resolve API key for template ${template.id}:`, error)
    throw new Error(`Failed to resolve API key for template: ${error instanceof Error ? error.message : 'Unknown error'}`)
  }
}

/**
 * Price field reader — reads from an in-memory template shape. Pure helper
 * used by billing-utils across api / dashboard / microbackend / player apps.
 */
export function extractPriceFields(template: PlatformModelTemplate): {
  usdCostPerCall: number
  inputCostUsdPerMtok: number
  outputCostUsdPerMtok: number
} {
  return {
    usdCostPerCall: Number(template.usd_cost_per_call || 0),
    inputCostUsdPerMtok: Number(template.input_cost_usd_per_mtok || 0),
    outputCostUsdPerMtok: Number(template.output_cost_usd_per_mtok || 0),
  }
}

/**
 * Price field writer counterpart. Retained for symmetry with
 * `extractPriceFields`; no current consumer outside this file post-Stage-5.
 */
export function buildPriceUpdateFields(prices: {
  usdCostPerCall: number
  inputCostUsdPerMtok: number
  outputCostUsdPerMtok: number
}): {
  usd_cost_per_call: number
  input_cost_usd_per_mtok: number
  output_cost_usd_per_mtok: number
} {
  return {
    usd_cost_per_call: prices.usdCostPerCall,
    input_cost_usd_per_mtok: prices.inputCostUsdPerMtok,
    output_cost_usd_per_mtok: prices.outputCostUsdPerMtok,
  }
}
