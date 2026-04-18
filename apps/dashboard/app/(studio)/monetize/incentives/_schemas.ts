import { z } from "zod"

export const SetIncentivesSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  welcomeBonusEnabled: z.boolean().default(false),
  welcomeBonusUsd: z.coerce
    .number()
    .min(0, "Amount must not be negative")
    .max(10_000, "Amount is too large")
    .default(0),
  dailyBonusEnabled: z.boolean().default(false),
  dailyBonusUsd: z.coerce
    .number()
    .min(0, "Amount must not be negative")
    .max(10_000, "Amount is too large")
    .default(0),
})

export type SetIncentivesInput = z.infer<typeof SetIncentivesSchema>
