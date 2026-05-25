/**
 * Anchor row reconciliation.
 *
 * The catalog (code) is source of truth for which bindings exist. The DB still
 * holds anchor rows in `platform_model_templates` because legacy FKs from
 * `model_endpoints`, `generation_tasks`, etc. point at those uuids. This file
 * keeps those anchor rows in sync with the catalog:
 *
 *   1. UPSERT every catalog binding's `(id, code, model_name, ...)` row, where
 *      `id = uuidv5(code)`. Idempotent — concurrent cold-start fan-out is safe.
 *   2. SELECT all rows and soft-delete (`deleted_at = now()`) any row whose
 *      `code` does NOT exist in the catalog any more.
 *   3. Warn (don't fail) on rows where `id !== uuidv5(code)` — indicates a row
 *      was written by something other than `reconcileAnchors`, possibly because
 *      the namespace UUID rotated. Manual cleanup required.
 *
 * Note: the existing `platform_model_templates` schema has no `code` column.
 * For Stage 1 we encode the binding code in the existing `model_name` +
 * `provider` columns (they uniquely identify a binding) and use the catalog's
 * deterministic `id` to UPSERT. A future migration may add an explicit `code`
 * column for clarity.
 */
import { inArray, isNull, sql } from "drizzle-orm"
import { db } from "../drizzle"
import { platform_model_templates } from "../schema/schema"
import { codeToUuid, makeBindingCode } from "./namespace"
import { projectBinding } from "./projection"
import { listAllResolvedBindings } from "./registry"

export interface ReconcileResult {
  /** Anchor rows newly inserted (or whose conflict caused them to be skipped). */
  inserted: number
  /** Anchor rows soft-deleted (catalog no longer references them). */
  softDeleted: number
  /** Rows whose id does not match `codeToUuid(code)`. Logged, not auto-fixed. */
  mismatched: number
}

interface DbAnchorRow {
  id: string
  model_name: string
  provider: string
  deleted_at: string | null
}

/**
 * Idempotent reconcile pass. Safe to invoke from multiple processes
 * concurrently — every write is INSERT ... ON CONFLICT DO NOTHING / UPDATE.
 */
export async function reconcileAnchors(): Promise<ReconcileResult> {
  const bindings = listAllResolvedBindings()
  if (bindings.length === 0) {
    return { inserted: 0, softDeleted: 0, mismatched: 0 }
  }

  // ----- 1. UPSERT each catalog binding as an anchor row ---------------------
  let inserted = 0
  for (const rb of bindings) {
    const projected = projectBinding(rb)
    // Build the column set the schema actually has. Drizzle insert wants the
    // raw column types; project a tiny subset of fields and rely on table
    // defaults for the rest.
    const insertValues = {
      id: projected.id,
      model_name: projected.model_name,
      corresponding_model_name: projected.corresponding_model_name,
      provider: projected.provider,
      base_url: projected.base_url,
      api_key: null as string | null,
      key_reference: projected.key_reference,
      is_active: true,
      billing_enabled: projected.billing_enabled,
      billing_mode: projected.billing_mode ?? "hybrid",
      model_description: projected.model_description ?? "",
      series: projected.series ?? "",
      model_type: projected.model_type ?? "text",
      icon: projected.icon,
      // Cast numeric pricing to drizzle-friendly string form. Schema columns
      // are `numeric` which Drizzle expects as string.
      usd_cost_per_call: String(projected.usd_cost_per_call ?? "0"),
      input_cost_usd_per_mtok: String(projected.input_cost_usd_per_mtok ?? "0"),
      output_cost_usd_per_mtok: String(
        projected.output_cost_usd_per_mtok ?? "0",
      ),
      group_id: projected.group_id,
      weight: projected.weight,
      supports_image_input: projected.supports_image_input ?? false,
      max_input_images: projected.max_input_images ?? null,
      is_multimodal_text_model: projected.is_multimodal_text_model ?? false,
      // Clear soft-delete if the row had been deleted in a previous catalog
      // version that no longer included this binding — we are reviving it.
      deleted_at: null,
    }

    // ON CONFLICT (id) DO UPDATE — keeps the row in sync with current catalog
    // pricing/weight/etc. Soft-deleted rows are revived (deleted_at = null).
    const result = await db
      .insert(platform_model_templates)
      .values(insertValues)
      .onConflictDoUpdate({
        target: platform_model_templates.id,
        set: {
          corresponding_model_name: insertValues.corresponding_model_name,
          base_url: insertValues.base_url,
          key_reference: insertValues.key_reference,
          billing_enabled: insertValues.billing_enabled,
          billing_mode: insertValues.billing_mode,
          model_description: insertValues.model_description,
          series: insertValues.series,
          model_type: insertValues.model_type,
          icon: insertValues.icon,
          usd_cost_per_call: insertValues.usd_cost_per_call,
          input_cost_usd_per_mtok: insertValues.input_cost_usd_per_mtok,
          output_cost_usd_per_mtok: insertValues.output_cost_usd_per_mtok,
          group_id: insertValues.group_id,
          weight: insertValues.weight,
          supports_image_input: insertValues.supports_image_input,
          max_input_images: insertValues.max_input_images,
          is_multimodal_text_model: insertValues.is_multimodal_text_model,
          deleted_at: null,
          updated_at: sql`CURRENT_TIMESTAMP`,
        },
      })
      .returning({ id: platform_model_templates.id })

    if (result.length > 0) inserted++
  }

  // ----- 2. Build the catalog code set for orphan detection ------------------
  const catalogCodes = new Set(bindings.map((b) => b.code))
  const catalogIds = new Set(bindings.map((b) => b.anchorUuid))

  // SELECT all anchor rows. We need model_name + provider to reconstruct the
  // legacy "code" since the column is not yet present on the schema.
  const rows = (await db
    .select({
      id: platform_model_templates.id,
      model_name: platform_model_templates.model_name,
      provider: platform_model_templates.provider,
      deleted_at: platform_model_templates.deleted_at,
    })
    .from(platform_model_templates)) as DbAnchorRow[]

  let softDeleted = 0
  let mismatched = 0
  const orphanIds: string[] = []
  for (const row of rows) {
    const reconstructedCode = makeBindingCode(row.model_name, row.provider)
    const expectedId = codeToUuid(reconstructedCode)
    if (row.id !== expectedId && catalogCodes.has(reconstructedCode)) {
      // Catalog claims this code, but the DB row has a non-derived id. Likely
      // a leftover from pre-catalog data. Warn loudly so an operator can purge.
      console.warn(
        `[catalog-reconcile] id mismatch for code='${reconstructedCode}': db.id=${row.id} expected=${expectedId}`,
      )
      mismatched++
      continue
    }
    if (!catalogIds.has(row.id) && row.deleted_at === null) {
      orphanIds.push(row.id)
    }
  }

  if (orphanIds.length > 0) {
    const updated = await db
      .update(platform_model_templates)
      .set({
        deleted_at: sql`CURRENT_TIMESTAMP`,
        updated_at: sql`CURRENT_TIMESTAMP`,
        is_active: false,
      })
      .where(inArray(platform_model_templates.id, orphanIds))
      .returning({ id: platform_model_templates.id })
    softDeleted = updated.length
  }

  return { inserted, softDeleted, mismatched }
}

/**
 * Diagnostic helper: list anchor row ids that exist in DB but not in the
 * current catalog. Cheaper than `reconcileAnchors` (no writes). Useful for
 * health checks and admin debugging.
 */
export async function findOrphanAnchorIds(): Promise<readonly string[]> {
  const catalogIds = new Set(
    listAllResolvedBindings().map((b) => b.anchorUuid),
  )
  const rows = (await db
    .select({ id: platform_model_templates.id })
    .from(platform_model_templates)
    .where(isNull(platform_model_templates.deleted_at))) as Array<{
    id: string
  }>
  return rows
    .map((r) => r.id)
    .filter((id) => !catalogIds.has(id))
}
