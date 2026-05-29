/**
 * Anchor row reconciliation.
 *
 * Post-Stage-5 `platform_model_templates` is an FK anchor only. Schema:
 *   (id uuid PK, code text NOT NULL UNIQUE, created_at, deleted_at)
 *
 * The catalog (code) is source of truth for which bindings exist. The anchor
 * row exists solely because legacy FKs from `model_usage` and
 * `generation_tasks` point at `platform_model_templates.id`. This file keeps
 * the anchor rows in sync with the catalog:
 *
 *   1. INSERT every catalog binding's row with `id = uuidv5(code)` ON CONFLICT
 *      (code) DO NOTHING. Idempotent — concurrent cold-start fan-out is safe.
 *      We deliberately DO NOT update existing rows here because staging carries
 *      historical anchor rows whose `id` is a random pre-uuidv5 UUID. Those
 *      historical ids are still referenced by FKs — overwriting them would
 *      break referential integrity. Routing-table compensates via the
 *      `dbIdLookup` map in `loadFromCatalog`.
 *   2. SELECT all rows, soft-delete (`deleted_at = now()`) any row whose
 *      `code` is no longer in the catalog (and isn't already soft-deleted).
 *      Gated by `opts.softDelete` (default true): the build-time runner passes
 *      `false` outside production so a preview build from a branch that removed
 *      a model can never soft-delete that anchor in a shared/prod DB. INSERT
 *      (step 1) is always safe and stays ungated.
 *   3. Warn (don't fail) on rows where `id !== uuidv5(code)`. Indicates a
 *      historical row that pre-dates the uuidv5 strategy.
 *
 * This file is post-Stage-5 safe — only touches (id, code, deleted_at).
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
export async function reconcileAnchors(
  opts: { softDelete?: boolean } = {},
): Promise<ReconcileResult> {
  const { softDelete = true } = opts
  const bindings = listAllResolvedBindings()
  if (bindings.length === 0) {
    return { inserted: 0, softDeleted: 0, mismatched: 0 }
  }

  // ----- 1. INSERT each catalog binding as an anchor row ---------------------
  // Post-Stage-5 the table is a slim FK anchor. We INSERT just (id, code);
  // created_at defaults to CURRENT_TIMESTAMP. We deliberately project
  // WITHOUT dbIdLookup so brand-new rows get id = uuidv5(code); historical
  // rows with random ids are protected by ON CONFLICT (code).
  let inserted = 0
  for (const rb of bindings) {
    const projected = projectBinding(rb)
    // `code` is required on the projected shape — projectBinding always
    // populates it from `${rb.model.modelName}@${rb.providerId}`.
    if (!projected.code) {
      console.warn(
        `[catalog-reconcile] skipping binding without code: ${rb.model.modelName} @ ${rb.provider.id}`,
      )
      continue
    }
    const insertValues = {
      id: projected.id,
      code: projected.code,
      deleted_at: null,
    } as const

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
    if (softDelete) {
      // Stage 5: only deleted_at remains as a mutable column. `updated_at` /
      // `is_active` are gone from the table.
      const updated = await db
        .update(platform_model_templates)
        .set({
          deleted_at: sql`CURRENT_TIMESTAMP`,
        })
        .where(inArray(platform_model_templates.id, orphanIds))
        .returning({ id: platform_model_templates.id })
      softDeleted = updated.length
    } else {
      // softDelete disabled (non-prod build): report but don't mutate. These
      // orphans get cleaned up by the next production build's reconcile.
      console.warn(
        `[catalog-reconcile] softDelete disabled — leaving ${orphanIds.length} orphan anchor(s) untouched: ${orphanIds.join(", ")}`,
      )
    }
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
