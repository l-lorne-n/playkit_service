import { z } from "zod"

export const UpdateAlertPrefsSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  webhookUrl: z
    .string()
    .max(500, "Webhook URL 过长")
    .refine((v) => v === "" || /^https?:\/\//i.test(v), {
      message: "Webhook URL 必须以 http:// 或 https:// 开头",
    })
    .default(""),
  email: z
    .string()
    .max(255, "Email 过长")
    .refine((v) => v === "" || /.+@.+\..+/.test(v), {
      message: "Email 格式不正确",
    })
    .default(""),
  spendThresholdUsd: z.coerce
    .number()
    .min(0, "阈值不能为负")
    .max(9999, "阈值过大")
    .default(0),
  dailyBudgetUsd: z.coerce
    .number()
    .min(0, "阈值不能为负")
    .max(9999, "阈值过大")
    .default(0),
})

export const UpdateNotificationPrefsSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  devGifts: z.boolean(),
  billing: z.boolean(),
  modelAvailability: z.boolean(),
})

export type UpdateAlertPrefsInput = z.infer<typeof UpdateAlertPrefsSchema>
export type UpdateNotificationPrefsInput = z.infer<
  typeof UpdateNotificationPrefsSchema
>
