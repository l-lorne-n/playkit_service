import { z } from "zod"

export const SuspendGameSchema = z.object({
  gameId: z.string().uuid("无效的游戏 ID"),
  suspended: z.boolean(),
  reason: z.string().max(500).optional().default(""),
})

export const DeleteGameSchema = z.object({
  gameId: z.string().uuid("无效的游戏 ID"),
})

export const UpdateDiscountSchema = z.object({
  gameId: z.string().uuid("无效的游戏 ID"),
  discountRate: z.coerce.number().min(0).max(1, "折扣率必须在 0 到 1 之间"),
})

export const ToggleHostSchema = z.object({
  gameId: z.string().uuid("无效的游戏 ID"),
  hosted: z.boolean(),
  reason: z.string().max(500).optional().default(""),
})

export const TransferGameSchema = z.object({
  gameId: z.string().uuid("无效的游戏 ID"),
  toUserId: z.string().min(1, "请选择接收的用户"),
  reason: z.string().max(500).optional().default(""),
})

export type SuspendGameInput = z.infer<typeof SuspendGameSchema>
export type DeleteGameInput = z.infer<typeof DeleteGameSchema>
export type UpdateDiscountInput = z.infer<typeof UpdateDiscountSchema>
export type ToggleHostInput = z.infer<typeof ToggleHostSchema>
export type TransferGameInput = z.infer<typeof TransferGameSchema>
