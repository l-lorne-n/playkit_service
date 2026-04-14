import { z } from "zod"

export const NotificationTypeEnum = z.enum(["info", "warning", "error"])

const timeRangeSchema = z
  .object({
    start: z.string().default(""),
    end: z.string().default(""),
  })
  .optional()

export const ConditionsSchema = z
  .object({
    model_names: z.array(z.string().min(1)).optional(),
    game_ids: z.array(z.string().min(1)).optional(),
    developer_ids: z.array(z.string().min(1)).optional(),
    time_range: timeRangeSchema,
  })
  .default({})

export const CreateNotificationSchema = z.object({
  title: z.string().min(1, "标题不能为空").max(1000),
  message: z.string().min(1, "内容不能为空").max(10000),
  type: NotificationTypeEnum,
  conditions: ConditionsSchema,
  startTime: z.string().nullable().optional(),
  endTime: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
})

export const UpdateNotificationSchema = z.object({
  id: z.string().min(1, "缺少通知 ID"),
  title: z.string().min(1, "标题不能为空").max(1000),
  message: z.string().min(1, "内容不能为空").max(10000),
  type: NotificationTypeEnum,
  conditions: ConditionsSchema,
  startTime: z.string().nullable().optional(),
  endTime: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
})

export const DeleteNotificationSchema = z.object({
  id: z.string().min(1, "缺少通知 ID"),
})

export const ToggleNotificationSchema = z.object({
  id: z.string().min(1, "缺少通知 ID"),
})

export type CreateNotificationInput = z.infer<typeof CreateNotificationSchema>
export type UpdateNotificationInput = z.infer<typeof UpdateNotificationSchema>
export type DeleteNotificationInput = z.infer<typeof DeleteNotificationSchema>
export type ToggleNotificationInput = z.infer<typeof ToggleNotificationSchema>
export type NotificationConditionsInput = z.infer<typeof ConditionsSchema>
