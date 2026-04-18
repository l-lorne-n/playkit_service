import { z } from "zod"

const StrategySchema = z.enum(["error", "warn", "pass"])

export const UpdateInputModerationSchema = z.object({
  buildId: z.string().uuid("Invalid build id"),
  enabled: z.boolean(),
  strategy: StrategySchema,
})

export const UpdateOutputModerationSchema = z.object({
  buildId: z.string().uuid("Invalid build id"),
  enabled: z.boolean(),
  strategy: StrategySchema,
})

export const SetBlockPlayerAccessSchema = z.object({
  buildId: z.string().uuid("Invalid build id"),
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
