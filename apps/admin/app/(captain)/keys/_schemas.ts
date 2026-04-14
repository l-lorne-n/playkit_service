import { z } from "zod"

export const CreateKeySchema = z.object({
  provider: z.string().min(1, "请选择 Provider"),
  keyName: z
    .string()
    .min(1, "密钥名称不能为空")
    .max(120, "密钥名称过长"),
  description: z.string().max(500, "描述过长"),
  apiKey: z.string().min(1, "API 密钥不能为空"),
  expiresAt: z.string(),
})

export const UpdateKeySchema = z.object({
  keyId: z.string().uuid("无效的密钥 ID"),
  keyName: z
    .string()
    .min(1, "密钥名称不能为空")
    .max(120, "密钥名称过长"),
  description: z.string().max(500, "描述过长"),
  apiKey: z.string(),
  isActive: z.boolean(),
  expiresAt: z.string(),
})

export const DeleteKeySchema = z.object({
  keyId: z.string().uuid("无效的密钥 ID"),
})

export const MigrateAndDeleteKeySchema = z.object({
  keyId: z.string().uuid("无效的密钥 ID"),
  targetKeyId: z.string().uuid("无效的目标密钥 ID"),
})

export const TestKeySchema = z.object({
  keyId: z.string().uuid("无效的密钥 ID"),
})

export type CreateKeyInput = z.infer<typeof CreateKeySchema>
export type UpdateKeyInput = z.infer<typeof UpdateKeySchema>
export type DeleteKeyInput = z.infer<typeof DeleteKeySchema>
export type MigrateAndDeleteKeyInput = z.infer<typeof MigrateAndDeleteKeySchema>
export type TestKeyInput = z.infer<typeof TestKeySchema>
