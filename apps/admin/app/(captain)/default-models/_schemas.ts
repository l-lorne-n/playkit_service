import { z } from "zod"

const VIRTUAL_NAME = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/

export const CreateDefaultModelSchema = z.object({
  virtualName: z
    .string()
    .min(1, "虚拟名称不能为空")
    .max(128, "虚拟名称过长")
    .regex(VIRTUAL_NAME, "只允许字母/数字/._-:"),
  templateName: z.string().min(1, "请选择模型组"),
  reason: z.string().max(500, "说明过长"),
})

export const UpdateDefaultModelSchema = z.object({
  rerouteId: z.string().uuid("无效的映射 ID"),
  newTemplateName: z.string().min(1, "请选择新模型组"),
})

export const DeleteDefaultModelSchema = z.object({
  rerouteId: z.string().uuid("无效的映射 ID"),
})

export type CreateDefaultModelInput = z.infer<typeof CreateDefaultModelSchema>
export type UpdateDefaultModelInput = z.infer<typeof UpdateDefaultModelSchema>
export type DeleteDefaultModelInput = z.infer<typeof DeleteDefaultModelSchema>
