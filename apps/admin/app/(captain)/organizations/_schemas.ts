import { z } from "zod"

export const UpdateOverdraftSchema = z.object({
  orgId: z.string().min(1),
  maxOverdraftUsd: z.coerce.number().min(0).max(100000, "透支额度过高"),
})

export const AdjustOrgWalletSchema = z.object({
  orgId: z.string().min(1),
  operation: z.enum(["add", "subtract"]),
  amount: z.coerce.number().positive("金额必须大于 0"),
  reason: z.string().min(1, "请填写操作原因").max(500),
})

export type UpdateOverdraftInput = z.infer<typeof UpdateOverdraftSchema>
export type AdjustOrgWalletInput = z.infer<typeof AdjustOrgWalletSchema>
