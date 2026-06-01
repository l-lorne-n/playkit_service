/**
 * Move old model_usage / generation_tasks rows into the cold-storage *_archive
 * tables (created by migration 0020). Rows are MOVED (delete + insert in one
 * atomic statement per batch) and never updated afterward.
 *
 * This is a deliberate operator action, NOT an auto-run migration: mass-moving
 * production rows should be paced and observed, not bundled into a deploy.
 *
 * Usage:
 *   ARCHIVE_OLDER_THAN_DAYS=90 ARCHIVE_BATCH_SIZE=5000 \
 *     pnpm --filter @playkit/db archive:model-usage
 *
 * Safe to interrupt and re-run: each batch is a single atomic statement, so a
 * crash leaves the row either fully in the live table or fully in the archive.
 * generation_tasks only archives terminal rows (never queued/running).
 */
import { sql } from "drizzle-orm"
import { db } from "../src/drizzle"

const DAYS = Number(process.env.ARCHIVE_OLDER_THAN_DAYS ?? "90")
const BATCH = Number(process.env.ARCHIVE_BATCH_SIZE ?? "5000")

function rowsAffected(res: unknown): number {
  return (res as { rowCount?: number | null }).rowCount ?? 0
}

async function archiveModelUsage(): Promise<number> {
  let total = 0
  for (;;) {
    const res = await db.execute(sql`
      WITH moved AS (
        DELETE FROM model_usage
        WHERE id IN (
          SELECT id FROM model_usage
          WHERE created_at < now() - (${DAYS} * interval '1 day')
          ORDER BY created_at ASC
          LIMIT ${BATCH}
        )
        RETURNING *
      )
      INSERT INTO model_usage_archive SELECT * FROM moved
    `)
    const moved = rowsAffected(res)
    total += moved
    console.log(`[archive] model_usage: moved ${moved} (total ${total})`)
    if (moved < BATCH) break
  }
  return total
}

async function archiveGenerationTasks(): Promise<number> {
  let total = 0
  for (;;) {
    const res = await db.execute(sql`
      WITH moved AS (
        DELETE FROM generation_tasks
        WHERE id IN (
          SELECT id FROM generation_tasks
          WHERE created_at < now() - (${DAYS} * interval '1 day')
            AND status NOT IN ('queued', 'running')
          ORDER BY created_at ASC
          LIMIT ${BATCH}
        )
        RETURNING *
      )
      INSERT INTO generation_tasks_archive SELECT * FROM moved
    `)
    const moved = rowsAffected(res)
    total += moved
    console.log(`[archive] generation_tasks: moved ${moved} (total ${total})`)
    if (moved < BATCH) break
  }
  return total
}

async function main(): Promise<void> {
  if (!Number.isFinite(DAYS) || DAYS < 0 || !Number.isFinite(BATCH) || BATCH < 1) {
    throw new Error(
      `invalid config: ARCHIVE_OLDER_THAN_DAYS=${process.env.ARCHIVE_OLDER_THAN_DAYS} ARCHIVE_BATCH_SIZE=${process.env.ARCHIVE_BATCH_SIZE}`,
    )
  }
  console.log(`[archive] cutoff: older than ${DAYS} days, batch ${BATCH}`)
  const mu = await archiveModelUsage()
  const gt = await archiveGenerationTasks()
  console.log(`[archive] done. model_usage=${mu}, generation_tasks=${gt}`)
  process.exit(0)
}

main().catch((err) => {
  console.error("[archive] failed:", err)
  process.exit(1)
})
