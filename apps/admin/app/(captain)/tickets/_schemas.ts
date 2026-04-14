import { z } from "zod"

export const TicketStatusEnum = z.enum([
  "open",
  "pending",
  "in_progress",
  "resolved",
  "closed",
  "expired",
])

export const AssignTicketSchema = z.object({
  ticketId: z.string().min(1, "缺少工单 ID"),
  assignedTo: z.string().min(1, "请选择负责人"),
})

export const UpdateTicketStatusSchema = z.object({
  ticketId: z.string().min(1, "缺少工单 ID"),
  status: TicketStatusEnum,
})

export const AddCategoryMaintainerSchema = z.object({
  categoryId: z.string().min(1, "缺少分类 ID"),
  userEmail: z.string().email("请输入有效的邮箱地址"),
  userName: z.string().max(255).optional().nullable(),
})

export const RemoveCategoryMaintainerSchema = z.object({
  categoryId: z.string().min(1, "缺少分类 ID"),
  userId: z.string().min(1, "缺少用户 ID"),
})

export const ExpireInactiveSchema = z.object({
  days: z.coerce.number().int().min(1).max(30).default(3),
})

export type AssignTicketInput = z.infer<typeof AssignTicketSchema>
export type UpdateTicketStatusInput = z.infer<typeof UpdateTicketStatusSchema>
export type AddCategoryMaintainerInput = z.infer<
  typeof AddCategoryMaintainerSchema
>
export type RemoveCategoryMaintainerInput = z.infer<
  typeof RemoveCategoryMaintainerSchema
>
export type ExpireInactiveInput = z.infer<typeof ExpireInactiveSchema>
