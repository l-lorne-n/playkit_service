import { z } from "zod"

export const BillingToEnum = z.enum(["player", "developer"])
export const BillingModeEnum = z.enum(["on_demand", "iap", "free"])

export const SetBillingModeSchema = z.object({
  buildId: z.string().uuid("Invalid build id"),
  billingTo: BillingToEnum,
  billingMode: BillingModeEnum,
})

export type SetBillingModeInput = z.infer<typeof SetBillingModeSchema>
