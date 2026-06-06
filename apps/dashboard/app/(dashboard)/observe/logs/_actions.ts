"use server"

import { revalidatePath } from "next/cache"
import { getGamesByOwner } from "@playkit/db"
import { getOwnerContext } from "@/utils/owner"
import {
  fail,
  isActor,
  ok,
  requireActorPlatformRole,
  validate,
  writeAudit,
  type ActionResult,
} from "@playkit/console/server"
import { ExportLogsSchema, type ExportLogsInput } from "./_schemas"
import { loadLogsForExport, toCsv } from "./_loaders"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

/**
 * Export the currently-filtered logs as a CSV string.
 *
 * We deliberately return the CSV body in the action `data` (rather than
 * spilling a file URL) — the client channels a `Blob` and triggers a download.
 * This avoids any new storage infrastructure and keeps the action auditable.
 */
export async function exportLogsCsvAction(
  input: ExportLogsInput,
): Promise<
  ActionResult<{ csv: string; filename: string; rowCount: number }>
> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(ExportLogsSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    // Owner-scoped (org id in org context), not the personal user id — else org
    // channels are wrongly rejected for export.
    const { ownerId } = await getOwnerContext()
    const owned = await getGamesByOwner(ownerId)
    if (!owned.some((g) => g.id === data.channelId)) {
      return fail("FORBIDDEN", "没有该 Channel 的访问权限")
    }

    const rows = await loadLogsForExport({
      channelId: data.channelId,
      userIdFilter: data.userId ?? "",
      actionFilter: data.action ?? "",
      search: data.search ?? "",
      limit: data.limit ?? 2000,
    })

    const csv = toCsv(rows)
    const filename = `playkit-logs-${data.channelId}-${Date.now()}.csv`

    await writeAudit(actor, {
      action: "observe_logs_export_csv",
      targetType: "logs_export",
      targetId: data.channelId,
      details: {
        channelId: data.channelId,
        action: data.action ?? null,
        userId: data.userId ?? null,
        rowCount: rows.length,
      },
    })

    revalidatePath("/observe/logs")
    return ok({ csv, filename, rowCount: rows.length })
  } catch (err) {
    console.error("[OBSERVE_LOGS] exportLogsCsvAction failed", err)
    return fail("INTERNAL", "导出失败")
  }
}
