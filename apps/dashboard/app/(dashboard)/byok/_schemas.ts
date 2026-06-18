import { z } from "zod"

const ProviderSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9-]+$/, "Invalid provider")

export const SetByokKeySchema = z.object({
  provider: ProviderSchema,
  apiKey: z.string().min(1, "API key is required").max(8000),
  /** ISO datetime; null/omitted = never expires. */
  expiresAt: z.string().datetime().nullable().optional(),
  /** true = this provider's models run ONLY on this key (no platform fallback). */
  exclusive: z.boolean().optional(),
})

export const DisableByokKeySchema = z.object({
  provider: ProviderSchema,
})

export type SetByokKeyInput = z.infer<typeof SetByokKeySchema>
export type DisableByokKeyInput = z.infer<typeof DisableByokKeySchema>
