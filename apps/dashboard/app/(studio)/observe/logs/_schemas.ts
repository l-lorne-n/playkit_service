import { z } from "zod"

/**
 * Observe · Logs — action input schemas.
 *
 * Logs are mostly read-only; the CSV export is the only mutation-like action
 * (it writes an audit trail but does not modify state).
 */

export const ExportLogsSchema = z.object({
  channelId: z.string().min(1, "缺少 Build"),
  action: z.string().optional(),
  userId: z.string().optional(),
  search: z.string().optional(),
  limit: z.number().int().positive().max(5000).optional(),
})

export type ExportLogsInput = z.infer<typeof ExportLogsSchema>
