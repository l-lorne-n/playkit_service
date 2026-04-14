import { z } from "zod"

export const RoleEnum = z.enum([
  "player",
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
])

export const UpdateUserRoleSchema = z.object({
  userId: z.string().min(1, "请选择用户"),
  role: RoleEnum,
})

export const SetBanSchema = z.object({
  userId: z.string().min(1),
  banned: z.boolean(),
})

export const AdjustWalletSchema = z.object({
  userId: z.string().min(1),
  operation: z.enum(["add", "subtract"]),
  amount: z.coerce.number().positive("金额必须大于 0"),
  reason: z.string().min(1, "请填写操作原因").max(500),
})

export const WalletStatusSchema = z.object({
  userId: z.string().min(1),
  active: z.boolean(),
})

export type UpdateUserRoleInput = z.infer<typeof UpdateUserRoleSchema>
export type SetBanInput = z.infer<typeof SetBanSchema>
export type AdjustWalletInput = z.infer<typeof AdjustWalletSchema>
export type WalletStatusInput = z.infer<typeof WalletStatusSchema>
