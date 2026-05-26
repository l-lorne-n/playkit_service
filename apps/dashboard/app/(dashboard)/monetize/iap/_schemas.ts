import { z } from "zod"

const skuRegex = /^[a-z0-9_.]+$/

export const CreateIapSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  sku: z
    .string()
    .min(1, "SKU is required")
    .max(64, "SKU is too long")
    .regex(skuRegex, "Only lowercase letters, digits, underscores and dots are allowed"),
  name: z.string().min(1, "Product name is required").max(200),
  description: z.string().max(1000).nullable().optional(),
  priceUsd: z.coerce.number().positive("Price must be greater than 0").max(9999),
  rechargeRate: z.coerce
    .number()
    .min(0, "Conversion rate must not be negative")
    .max(1, "Conversion rate must not exceed 1")
    .default(0.65),
  platformProductId: z.string().max(200).nullable().optional(),
  isActive: z.boolean().default(true),
})

export const UpdateIapSchema = CreateIapSchema.extend({
  productId: z.string().uuid("Invalid product id"),
})

export const ToggleIapActiveSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  productId: z.string().uuid("Invalid product id"),
  isActive: z.boolean(),
})

export const DeleteIapSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  productId: z.string().uuid("Invalid product id"),
})

export const ReorderIapSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  order: z.record(z.string().uuid(), z.number().int().nonnegative()),
})

export type CreateIapInput = z.infer<typeof CreateIapSchema>
export type UpdateIapInput = z.infer<typeof UpdateIapSchema>
export type ToggleIapActiveInput = z.infer<typeof ToggleIapActiveSchema>
export type DeleteIapInput = z.infer<typeof DeleteIapSchema>
export type ReorderIapInput = z.infer<typeof ReorderIapSchema>
