import { z } from "zod"

export const ModelTypeSchema = z.enum(["text", "image", "transcription", "tts", "3d"])

export const UpdateCircuitBreakerSchema = z.object({
  enabled: z.boolean(),
  failureThreshold: z
    .number()
    .int("必须为整数")
    .min(1, "最小为 1")
    .max(100, "最大为 100"),
  resetTimeoutMs: z
    .number()
    .int("必须为整数")
    .min(1000, "最小为 1000ms")
    .max(600000, "最大为 600000ms"),
  halfOpenMaxAttempts: z
    .number()
    .int("必须为整数")
    .min(1, "最小为 1")
    .max(10, "最大为 10"),
})

export const SetGlobalLastResortEnabledSchema = z.object({
  enabled: z.boolean(),
})

export const SetGlobalLastResortSlotSchema = z.object({
  modelType: ModelTypeSchema,
  templateId: z.string().uuid("无效的模板 ID").nullable(),
})

export const ResetCircuitSchema = z
  .object({
    modelName: z.string().trim().min(1).optional(),
    resetAll: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.modelName) !== Boolean(v.resetAll), {
    message: "必须提供 modelName 或 resetAll 之一",
  })

export type UpdateCircuitBreakerInput = z.infer<
  typeof UpdateCircuitBreakerSchema
>
export type SetGlobalLastResortEnabledInput = z.infer<
  typeof SetGlobalLastResortEnabledSchema
>
export type SetGlobalLastResortSlotInput = z.infer<
  typeof SetGlobalLastResortSlotSchema
>
export type ResetCircuitInput = z.infer<typeof ResetCircuitSchema>
