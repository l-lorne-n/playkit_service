"use server"

import { revalidatePath } from "next/cache"
import {
  fail,
  isActor,
  ok,
  requireActorPlatformRole,
  validate,
  writeAudit,
  type ActionResult,
} from "@playkit/console/server"
import { assertChannelOwnership } from "../../monetize/_lib/resolve-channel"
import { ExportSpendSchema, type ExportSpendInput } from "./_schemas"
import { loadSpendForExport, spendByModelToCsv } from "./_loaders"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

/**
 * Export the current spend aggregation (`byModel`) as a CSV string.
 *
 * Returns the CSV body in `data.csv`; the client writes the blob and triggers a
 * download — no server-side storage touched.
 */
export async function exportSpendCsvAction(
  input: ExportSpendInput,
): Promise<
  ActionResult<{ csv: string; filename: string; rowCount: number }>
> {
  const actor = await requireActorPlatformRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(ExportSpendSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ownership = await assertChannelOwnership(data.channelId, { scope: "spend:read" })
  if (!ownership) return fail("NOT_FOUND", "Channel 不存在或无权限")

  try {
    const rows = await loadSpendForExport(data.channelId, data.range)
    const csv = spendByModelToCsv(rows)
    const filename = `playkit-spend-${data.channelId}-${data.range}-${Date.now()}.csv`

    await writeAudit(actor, {
      action: "observe_spend_export_csv",
      targetType: "spend_export",
      targetId: data.channelId,
      details: { range: data.range, rowCount: rows.length },
    })

    revalidatePath("/observe/spend")
    return ok({ csv, filename, rowCount: rows.length })
  } catch (err) {
    console.error("[OBSERVE_SPEND] exportSpendCsvAction failed", err)
    return fail("INTERNAL", "导出失败")
  }
}
