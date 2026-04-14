import { z } from "zod"

/**
 * Logs 模块主要是只读的。这里保留 schemas 以备后续扩展
 * （例如导出、删除历史条目），当前仅用于 action 输入校验。
 */

export const ExportLogsSchema = z.object({
  tab: z.enum(["system", "admin"]),
  gameId: z.string().optional(),
  userId: z.string().optional(),
  action: z.string().optional(),
  adminUserId: z.string().optional(),
  actionType: z.string().optional(),
  targetType: z.string().optional(),
})

export type ExportLogsInput = z.infer<typeof ExportLogsSchema>
