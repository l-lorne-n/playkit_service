import { z } from "zod"

/* ----------------- Player gift codes ----------------- */
export const CreateGiftCodeSchema = z.object({
  creditsUsd: z.coerce.number().positive("Amount must be greater than 0").max(10000),
  maxUses: z.coerce.number().int().positive("Max uses must be greater than 0").max(100000),
  expiresInDays: z.coerce.number().int().min(0).max(3650).default(0),
})

export const DisableGiftCodeSchema = z.object({
  id: z.string().min(1, "Gift Code ID is required"),
})

export const DeleteGiftCodeSchema = z.object({
  id: z.string().min(1),
})

/* ----------------- Recharge promotions ----------------- */
export const PromotionTypeEnum = z.enum([
  "first_recharge",
  "cumulative",
  "time_limited",
  "special",
])

const promotionShape = {
  name: z
    .string()
    .min(1, "Promotion name is required")
    .max(100)
    .regex(/^[a-z0-9_-]+$/i, "Only letters, digits, underscores and hyphens are allowed"),
  displayName: z.string().min(1, "Display name is required").max(200),
  description: z.string().max(2000).nullable().optional(),
  promotionType: PromotionTypeEnum,
  discountRate: z.coerce.number().min(0).max(1).nullable().optional(),
  discountAmount: z.coerce.number().nonnegative().nullable().optional(),
  maxDiscount: z.coerce.number().nonnegative().nullable().optional(),
  minAmount: z.coerce.number().nonnegative().nullable().optional(),
  isActive: z.boolean().default(true),
  validFrom: z.string().nullable().optional(),
  validUntil: z.string().nullable().optional(),
}

export const CreatePromotionSchema = z
  .object(promotionShape)
  .refine((v) => (v.discountRate ?? null) !== null || (v.discountAmount ?? null) !== null, {
    message: "At least one of discount rate or fixed discount must be set",
    path: ["discountRate"],
  })

export const UpdatePromotionSchema = z
  .object({ id: z.string().min(1), ...promotionShape })
  .refine((v) => (v.discountRate ?? null) !== null || (v.discountAmount ?? null) !== null, {
    message: "At least one of discount rate or fixed discount must be set",
    path: ["discountRate"],
  })

export const TogglePromotionSchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean(),
})

export const DeletePromotionSchema = z.object({
  id: z.string().min(1),
})

export type CreateGiftCodeInput = z.infer<typeof CreateGiftCodeSchema>
export type DisableGiftCodeInput = z.infer<typeof DisableGiftCodeSchema>
export type DeleteGiftCodeInput = z.infer<typeof DeleteGiftCodeSchema>
export type CreatePromotionInput = z.infer<typeof CreatePromotionSchema>
export type UpdatePromotionInput = z.infer<typeof UpdatePromotionSchema>
export type TogglePromotionInput = z.infer<typeof TogglePromotionSchema>
export type DeletePromotionInput = z.infer<typeof DeletePromotionSchema>
