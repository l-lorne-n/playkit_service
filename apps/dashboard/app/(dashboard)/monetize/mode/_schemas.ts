import { z } from "zod"

export const BillingToEnum = z.enum(["player", "developer"])
export const BillingModeEnum = z.enum(["on_demand", "iap", "free"])

export const SetBillingModeSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  billingTo: BillingToEnum,
  billingMode: BillingModeEnum,
  blockPlayerAiAccess: z.boolean(),
})

export type SetBillingModeInput = z.infer<typeof SetBillingModeSchema>
