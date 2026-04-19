import { z } from "zod"

const StrategySchema = z.enum(["error", "warn", "pass"])

export const UpdateInputModerationSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  enabled: z.boolean(),
  strategy: StrategySchema,
})

export const UpdateOutputModerationSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  enabled: z.boolean(),
  strategy: StrategySchema,
})

export const SetBlockPlayerAccessSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  blocked: z.boolean(),
})

export type UpdateInputModerationInput = z.infer<
  typeof UpdateInputModerationSchema
>
export type UpdateOutputModerationInput = z.infer<
  typeof UpdateOutputModerationSchema
>
export type SetBlockPlayerAccessInput = z.infer<
  typeof SetBlockPlayerAccessSchema
>
