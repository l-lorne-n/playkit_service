import { z } from "zod"

// Edge Config item key regex (Vercel constraint).
const ProviderIdSchema = z
  .string()
  .min(1, "Provider id 不能为空")
  .max(120, "Provider id 过长")
  .regex(/^[A-Za-z0-9_-]+$/, "只允许字母、数字、下划线和连字符")

const KeyNameSchema = z
  .string()
  .max(120, "Key 名称过长")

export const SetLabelSchema = z.object({
  provider: ProviderIdSchema,
  label: z.string().max(200, "Label 过长"),
})

export const AddKeySchema = z.object({
  provider: ProviderIdSchema,
  /** Display name for the new key (optional from the operator's perspective). */
  keyName: KeyNameSchema,
  /** Plaintext API key. Encrypted before write to Edge Config. */
  apiKey: z.string().min(1, "API 密钥不能为空"),
})

export const RemoveKeySchema = z.object({
  provider: ProviderIdSchema,
  /** Zero-based index in the provider's keys[] array. */
  keyIndex: z.number().int().nonnegative("索引必须为非负整数"),
})

export const SetKeyNameSchema = z.object({
  provider: ProviderIdSchema,
  keyIndex: z.number().int().nonnegative("索引必须为非负整数"),
  name: KeyNameSchema,
})

export const CreateProviderSchema = z.object({
  provider: ProviderIdSchema,
  label: z.string().max(200, "Label 过长"),
  /** Name for the first key. */
  keyName: KeyNameSchema,
  /** First key for the new provider (required — empty pool would be pointless). */
  apiKey: z.string().min(1, "API 密钥不能为空"),
})

export const RemoveProviderSchema = z.object({
  provider: ProviderIdSchema,
})

export const TestKeySchema = z.object({
  provider: ProviderIdSchema,
  /** Zero-based index in the provider's keys[] array to test. */
  keyIndex: z.number().int().nonnegative("索引必须为非负整数"),
})

export type SetLabelInput = z.infer<typeof SetLabelSchema>
export type AddKeyInput = z.infer<typeof AddKeySchema>
export type RemoveKeyInput = z.infer<typeof RemoveKeySchema>
export type SetKeyNameInput = z.infer<typeof SetKeyNameSchema>
export type CreateProviderInput = z.infer<typeof CreateProviderSchema>
export type RemoveProviderInput = z.infer<typeof RemoveProviderSchema>
export type TestKeyInput = z.infer<typeof TestKeySchema>
