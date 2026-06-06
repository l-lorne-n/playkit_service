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

export const UpdateOrgSchema = z.object({
  orgId: z.string().min(1),
  name: z.string().min(1, "名称不能为空").max(256),
  slug: z
    .string()
    .max(256)
    .regex(/^[a-z0-9-]*$/, "slug 只能包含小写字母、数字和连字符")
    .optional(),
})

export const RemoveOrgMemberSchema = z.object({
  orgId: z.string().min(1),
  userId: z.string().min(1),
})

export type UpdateOverdraftInput = z.infer<typeof UpdateOverdraftSchema>
export type AdjustOrgWalletInput = z.infer<typeof AdjustOrgWalletSchema>
export type UpdateOrgInput = z.infer<typeof UpdateOrgSchema>
export type RemoveOrgMemberInput = z.infer<typeof RemoveOrgMemberSchema>
