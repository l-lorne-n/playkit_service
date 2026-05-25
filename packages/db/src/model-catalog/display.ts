/**
 * `model_display` reader.
 *
 * The Stage-0 `model_display` table holds the small set of admin-editable UX
 * knobs that survive the catalog migration (is_recommended, display_order,
 * badge_text, optional description/icon overrides). It is keyed by `code`,
 * which is either a `bindingCode` (when `scope='binding'`) or a `modelName`
 * (when `scope='model'`).
 *
 * Returning a flat `Map<code, DisplayRow>` lets projection code do O(1)
 * overlay lookups without caring about scope at the call site — the row's
 * `scope` field disambiguates if the same string ever appeared in both
 * universes.
 */
import { db } from "../drizzle"
import { model_display } from "../schema/schema"

export type DisplayScope = "model" | "binding"

export interface DisplayRow {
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

/**
 * Bulk-read every `model_display` row. Caller is responsible for caching;
 * downstream callers normally piggy-back on the routing-table L1/L2 cache.
 */
export async function readAllDisplay(): Promise<Map<string, DisplayRow>> {
  const rows = await db.select().from(model_display)
  const out = new Map<string, DisplayRow>()
  for (const r of rows) {
    // Defensive parse: the DB CHECK constraint enforces scope ∈ {model,binding}
    // but the column is plain text in the type, so narrow here.
    const scope: DisplayScope = r.scope === "binding" ? "binding" : "model"
    out.set(r.code, {
      code: r.code,
      scope,
      is_recommended: r.is_recommended,
      display_order: r.display_order,
      badge_text: r.badge_text ?? null,
      description_override: r.description_override ?? null,
      icon_override: r.icon_override ?? null,
      updated_at: r.updated_at,
      updated_by: r.updated_by ?? null,
    })
  }
  return out
}

/**
 * Lookup helper: given a display map and a code, return the row or undefined.
 * Pure utility — does no IO.
 */
export function lookupDisplay(
  map: ReadonlyMap<string, DisplayRow>,
  code: string,
): DisplayRow | undefined {
  return map.get(code)
}
