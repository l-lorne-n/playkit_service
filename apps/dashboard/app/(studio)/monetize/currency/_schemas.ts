import { z } from "zod"

export const SetCurrencySchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  usdToDisplayRate: z.coerce
    .number()
    .positive("Display rate must be greater than 0")
    .max(1_000_000, "Display rate is too large"),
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

export type SetCurrencyInput = z.infer<typeof SetCurrencySchema>
