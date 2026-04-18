import { z } from "zod"

export const SetCurrencySchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  usdToDisplayRate: z.coerce
    .number()
    .positive("Display rate must be greater than 0")
    .max(1_000_000, "Display rate is too large"),
})

export type SetCurrencyInput = z.infer<typeof SetCurrencySchema>
