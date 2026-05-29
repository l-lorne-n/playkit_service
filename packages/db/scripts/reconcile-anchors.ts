/**
 * Build-time anchor reconciliation.
 *
 * Wired into apps/api's Vercel buildCommand (see apps/api/vercel.json). The
 * code-defined catalog (packages/db/src/model-catalog/) is the source of truth
 * for which model bindings exist; this script keeps the slim
 * `platform_model_templates` anchor rows in sync at deploy time so the new
 * deployment's `model_usage` / `generation_tasks` FK targets exist the moment
 * it starts serving.
 *
 * Why build-time, not cold-start:
 *   - The catalog only changes when code changes — i.e. on deploy. Reconciling
 *     once per deploy (at build) instead of once per lambda cold start removes
 *     redundant DB writes across every serverless instance on every boot.
 *   - Vercel only promotes a deployment after its build succeeds, so anchors
 *     exist before the new code serves a single request.
 *
 * Safety:
 *   - INSERT (additive) runs in every environment — a preview adding rows the
 *     prod code doesn't know about is harmless.
 *   - soft-delete (orphan -> deleted_at) runs ONLY when VERCEL_ENV==='production'.
 *     A preview build from a branch that removed a model must never soft-delete
 *     that anchor in a shared/prod DB.
 *
 * Imports the reconcile module directly (not via model-catalog/index) so the
 * build step doesn't pull in the Redis-backed overrides chain — reconcile only
 * needs the DB.
 */
import { reconcileAnchors } from "../src/model-catalog/reconcile"
import { pool } from "../src/drizzle"

async function main(): Promise<void> {
  const isProd = process.env.VERCEL_ENV === "production"

  if (!process.env.DATABASE_URL) {
    // Build-time reconcile is the SOLE path that creates anchor rows
    // (reconcileAnchorsAtStartup is wired nowhere). In production a missing
    // DATABASE_URL means a new model's anchor never gets inserted and its
    // first model_usage insert FK-fails at runtime with no deploy-time signal.
    // So: fail the production build loudly; only previews/dev may skip.
    if (isProd) {
      console.error(
        "[build-reconcile] DATABASE_URL missing in a production build — refusing to deploy.",
      )
      process.exit(1)
    }
    console.warn(
      "[build-reconcile] DATABASE_URL not set — skipping anchor reconcile (non-prod).",
    )
    return
  }

  console.log(
    `[build-reconcile] VERCEL_ENV=${
      process.env.VERCEL_ENV ?? "(unset)"
    } -> softDelete=${isProd}`,
  )

  const result = await reconcileAnchors({ softDelete: isProd })
  console.log("[build-reconcile] done:", result)
}

main()
  .then(async () => {
    await pool.end()
    process.exit(0)
  })
  .catch(async (err) => {
    console.error("[build-reconcile] FAILED:", err)
    await pool.end().catch(() => {})
    // Fail the build loudly: if anchors weren't reconciled we don't want the
    // deployment to be promoted and start serving.
    process.exit(1)
  })
