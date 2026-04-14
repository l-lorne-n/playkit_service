import { z } from "zod"

const modelNameSchema = z
  .string()
  .trim()
  .min(1, "模型名称不能为空")
  .max(200, "模型名称过长")

export const CreateRerouteSchema = z
  .object({
    sourceModelName: modelNameSchema,
    targetModelName: modelNameSchema,
    reason: z.string().trim().max(500),
    isActive: z.boolean(),
  })
  .refine((data) => data.sourceModelName !== data.targetModelName, {
    path: ["targetModelName"],
    message: "源模型和目标模型不能相同",
  })

export const UpdateRerouteSchema = z
  .object({
    rerouteId: z.string().uuid("无效的规则 ID"),
    sourceModelName: modelNameSchema,
    targetModelName: modelNameSchema,
    reason: z.string().trim().max(500),
    isActive: z.boolean(),
  })
  .refine((data) => data.sourceModelName !== data.targetModelName, {
    path: ["targetModelName"],
    message: "源模型和目标模型不能相同",
  })

export const ToggleRerouteSchema = z.object({
  rerouteId: z.string().uuid("无效的规则 ID"),
})

export const DeleteRerouteSchema = z.object({
  rerouteId: z.string().uuid("无效的规则 ID"),
})

export type CreateRerouteInput = z.infer<typeof CreateRerouteSchema>
export type UpdateRerouteInput = z.infer<typeof UpdateRerouteSchema>
export type ToggleRerouteInput = z.infer<typeof ToggleRerouteSchema>
export type DeleteRerouteInput = z.infer<typeof DeleteRerouteSchema>
