/**
 * Anchor row reconciliation.
 *
 * The catalog (code) is source of truth for which bindings exist. The DB still
 * holds anchor rows in `platform_model_templates` because legacy FKs from
 * `model_usage`, `generation_tasks`, etc. point at those uuids. This file
 * keeps those anchor rows in sync with the catalog:
 *
 *   1. INSERT every catalog binding's row with `id = uuidv5(code)` ON CONFLICT
 *      (code) DO NOTHING. Idempotent — concurrent cold-start fan-out is safe.
 *      We deliberately DO NOT update existing rows here because staging carries
 *      historical anchor rows whose `id` is a random pre-uuidv5 UUID. Those
 *      historical ids are still referenced by FKs from model_usage /
 *      generation_tasks — overwriting them would break referential integrity.
 *      Catalog-driven mutation of business fields happens at projection time,
 *      not in the DB row.
 *   2. SELECT all rows, soft-delete (`deleted_at = now()`) any row whose
 *      `code` is no longer in the catalog (and isn't already soft-deleted).
 *   3. Warn (don't fail) on rows where `id !== uuidv5(code)`. Indicates a
 *      historical row that pre-dates the uuidv5 strategy; routing-table
 *      compensates via `dbIdLookup`.
 *
 * Post-0011b the `code` column is NOT NULL + UNIQUE on every row, so
 * `ON CONFLICT (code)` is well-defined.
 */
import { inArray, isNull, sql } from "drizzle-orm"
import { db } from "../drizzle"
import { platform_model_templates } from "../schema/schema"
import { codeToUuid } from "./namespace"
import { projectBinding } from "./projection"
import { listAllResolvedBindings } from "./registry"

export interface ReconcileResult {
  /** Anchor rows newly inserted (catalog binding had no DB row before). */
  inserted: number
  /** Anchor rows soft-deleted (catalog no longer references them). */
  softDeleted: number
  /** Rows whose id does not match `codeToUuid(code)`. Logged, not auto-fixed. */
  mismatched: number
}

interface DbAnchorRow {
  id: string
  code: string | null
  deleted_at: string | null
}

/**
 * Idempotent reconcile pass. Safe to invoke from multiple processes
 * concurrently — every write is INSERT ... ON CONFLICT (code) DO NOTHING.
 */
export async function reconcileAnchors(): Promise<ReconcileResult> {
  const bindings = listAllResolvedBindings()
  if (bindings.length === 0) {
    return { inserted: 0, softDeleted: 0, mismatched: 0 }
  }

  // ----- 1. INSERT each catalog binding as an anchor row ---------------------
  // We project WITHOUT dbIdLookup so brand-new rows get id = uuidv5(code).
  // Historical rows with mismatched ids are protected by ON CONFLICT (code).
  let inserted = 0
  for (const rb of bindings) {
    const projected = projectBinding(rb)
    const insertValues = {
      id: projected.id,
      code: projected.code ?? null,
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
      deleted_at: null,
    }

    // ON CONFLICT (code) DO NOTHING — historical rows (random id, same code)
    // are preserved untouched so their legacy FK references stay intact. We
    // only INSERT when this code has never been seen in the DB before.
    const result = await db
      .insert(platform_model_templates)
      .values(insertValues)
      .onConflictDoNothing({
        target: platform_model_templates.code,
      })
      .returning({ id: platform_model_templates.id })

    if (result.length > 0) inserted++
  }

  // ----- 2. Build the catalog code set for orphan detection ------------------
  const catalogCodes = new Set(bindings.map((b) => b.code))

  // Read every anchor row's id + code so we can:
  //   a) flag rows whose id doesn't match codeToUuid(code) (historical drift)
  //   b) find orphan rows (code not in catalog) to soft-delete
  const rows = (await db
    .select({
      id: platform_model_templates.id,
      code: platform_model_templates.code,
      deleted_at: platform_model_templates.deleted_at,
    })
    .from(platform_model_templates)) as DbAnchorRow[]

  let mismatched = 0
  const orphanIds: string[] = []
  for (const row of rows) {
    if (row.code == null) {
      // Should never happen post-0011b (NOT NULL constraint). If it does,
      // skip — schema invariant is the proper place to fix it, not this scan.
      continue
    }
    const expectedId = codeToUuid(row.code)
    if (row.id !== expectedId) {
      // Historical row with pre-uuidv5 id. routing-table uses dbIdLookup to
      // honor this id at projection time, so it's a warning, not a fault.
      console.warn(
        `[catalog-reconcile] id mismatch for code='${row.code}': db.id=${row.id} expected=${expectedId}`,
      )
      mismatched++
    }
    if (!catalogCodes.has(row.code) && row.deleted_at === null) {
      orphanIds.push(row.id)
    }
  }

  let softDeleted = 0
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
 * Cold-start safe wrapper around `reconcileAnchors`. Swallows errors with a
 * loud log so a transient DB/Redis hiccup during serverless INIT can't crash
 * the lambda — routing-table will continue from the catalog (in-memory) even
 * if anchor rows aren't synced this boot.
 *
 * Returns the result on success, or `null` on caught failure.
 */
export async function reconcileAnchorsAtStartup(): Promise<ReconcileResult | null> {
  const t0 = Date.now()
  try {
    const result = await reconcileAnchors()
    console.log(
      `[catalog-reconcile] startup reconcile ok in ${Date.now() - t0}ms:`,
      result,
    )
    return result
  } catch (err) {
    console.error(
      `[catalog-reconcile] startup reconcile FAILED in ${Date.now() - t0}ms (continuing):`,
      err,
    )
    return null
  }
}

/**
 * Diagnostic helper: list anchor row ids that exist in DB but not in the
 * current catalog. Cheaper than `reconcileAnchors` (no writes). Useful for
 * health checks and admin debugging.
 */
export async function findOrphanAnchorIds(): Promise<readonly string[]> {
  const catalogCodes = new Set(
    listAllResolvedBindings().map((b) => b.code),
  )
  const rows = (await db
    .select({
      id: platform_model_templates.id,
      code: platform_model_templates.code,
    })
    .from(platform_model_templates)
    .where(isNull(platform_model_templates.deleted_at))) as Array<{
    id: string
    code: string | null
  }>
  return rows
    .filter((r) => r.code == null || !catalogCodes.has(r.code))
    .map((r) => r.id)
}
