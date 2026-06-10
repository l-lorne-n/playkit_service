import { z } from "zod"

export const BillingToEnum = z.enum(["player", "developer"])
export const BillingModeEnum = z.enum(["on_demand", "iap", "free"])

export const SetBillingModeSchema = z
  .object({
    channelId: z.string().uuid("Invalid channel id"),
    billingTo: BillingToEnum,
    billingMode: BillingModeEnum,
    blockPlayerAiAccess: z.boolean(),
  })
  // 与 UI 联动规则保持一致，防止构造请求绕过：
  // 开发者付费只支持按量计费；玩家付费不允许屏蔽玩家 AI 访问
  .refine((d) => d.billingTo !== "developer" || d.billingMode === "on_demand", {
    message: "Developer-paid billing only supports the on_demand mode",
    path: ["billingMode"],
  })
  .refine((d) => d.billingTo !== "player" || d.blockPlayerAiAccess === false, {
    message: "blockPlayerAiAccess is only available when the developer pays",
    path: ["blockPlayerAiAccess"],
  })

export type SetBillingModeInput = z.infer<typeof SetBillingModeSchema>
