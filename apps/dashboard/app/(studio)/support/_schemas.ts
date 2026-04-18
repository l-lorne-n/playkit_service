import { z } from "zod"

export const CreateTicketSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(10000),
  categoryId: z.string().min(1),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
})

export type CreateTicketInput = z.infer<typeof CreateTicketSchema>

export const ReplySchema = z.object({
  ticketId: z.string().min(1),
  content: z.string().min(1).max(10000),
})

export type ReplyInput = z.infer<typeof ReplySchema>

export const TicketIdSchema = z.object({
  ticketId: z.string().min(1),
})

export type TicketIdInput = z.infer<typeof TicketIdSchema>
