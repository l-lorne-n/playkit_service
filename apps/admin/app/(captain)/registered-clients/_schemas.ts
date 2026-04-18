import { z } from "zod"

const CLIENT_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/

export const CreateClientSchema = z.object({
  clientId: z
    .string()
    .min(2, "Client ID 至少 2 个字符")
    .max(64, "Client ID 过长")
    .regex(CLIENT_ID_REGEX, "只允许字母、数字、下划线、连字符"),
  clientName: z.string().min(1, "请填写显示名称").max(120, "名称过长"),
  autoConsent: z.boolean(),
  allowedScopes: z
    .array(z.string().min(1))
    .min(1, "请至少选择一个 scope"),
  allowedGameIds: z.string().optional(),
  notes: z.string(),
})

export const UpdateClientSchema = z.object({
  id: z.string().uuid("无效的客户端 ID"),
  clientName: z.string().min(1).max(120).optional(),
  autoConsent: z.boolean().optional(),
  allowedScopes: z.array(z.string().min(1)).optional(),
  allowedGameIds: z.string().optional(),
  notes: z.string().optional(),
  isActive: z.boolean().optional(),
})

export const ToggleActiveSchema = z.object({
  id: z.string().uuid("无效的客户端 ID"),
  isActive: z.boolean(),
})

export const IdOnlySchema = z.object({
  id: z.string().uuid("无效的客户端 ID"),
})

export type CreateClientInput = z.infer<typeof CreateClientSchema>
export type UpdateClientInput = z.infer<typeof UpdateClientSchema>
export type ToggleActiveInput = z.infer<typeof ToggleActiveSchema>
export type IdOnlyInput = z.infer<typeof IdOnlySchema>
