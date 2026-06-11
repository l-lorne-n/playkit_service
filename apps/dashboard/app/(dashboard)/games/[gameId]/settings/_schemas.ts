import { z } from "zod"

const GameIdSchema = z.string().uuid()

export const UpdateGameSettingsSchema = z.object({
  gameId: GameIdSchema,
  name: z.string().trim().min(1).max(255),
  description: z
    .string()
    .max(5000)
    .nullable()
    .optional()
    .transform((v) => (v && v.trim().length > 0 ? v.trim() : null)),
})

export const GameIdOnlySchema = z.object({
  gameId: GameIdSchema,
})

export const TransferGameSchema = z.object({
  gameId: GameIdSchema,
  // The destination workspace identifier. Either an org_xxx (organization
  // workspace) or a user_xxx (the caller's personal workspace).
  toOwnerId: z.string().min(1),
  // Type-the-game-name confirmation, validated server-side against the row.
  confirmName: z.string().min(1),
})

export const DeleteGameSchema = z.object({
  gameId: GameIdSchema,
  confirmName: z.string().min(1),
})

export type UpdateGameSettingsInput = z.infer<typeof UpdateGameSettingsSchema>
export type TransferGameInput = z.infer<typeof TransferGameSchema>
export type DeleteGameInput = z.infer<typeof DeleteGameSchema>
