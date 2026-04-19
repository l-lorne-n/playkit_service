import { z } from "zod"

/**
 * Observe · Spend — action input schemas. Only export is the CSV serialiser.
 */

export const SpendRangeSchema = z.enum(["24h", "7d", "30d", "90d"])
export type SpendRangeInput = z.infer<typeof SpendRangeSchema>

export const ExportSpendSchema = z.object({
  channelId: z.string().min(1, "缺少 Build"),
  range: SpendRangeSchema,
})
export type ExportSpendInput = z.infer<typeof ExportSpendSchema>
