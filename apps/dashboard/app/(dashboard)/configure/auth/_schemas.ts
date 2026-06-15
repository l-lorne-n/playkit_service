import { z } from "zod"
import { isScope, isBundleAlias } from "@playkit/auth/scopes"

/**
 * Build 身份信息（name / short_name / description）。
 * channel_type / icon 不在这里改——channel 是结构性属性，应走专用的频道管理流程。
 */
export const UpdateAuthBasicsSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  name: z
    .string()
    .min(1, "名称不能为空")
    .max(255, "名称过长")
    .transform((v) => v.trim()),
  shortName: z
    .string()
    .max(32, "简短标识不超过 32 个字符")
    .regex(/^[a-z]+$/, "只允许小写字母")
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  description: z
    .string()
    .max(2000, "描述过长")
    .nullable()
    .optional(),
})

export const CreateTokenSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  name: z
    .string()
    .min(1, "名称不能为空")
    .max(50, "名称过长")
    .transform((v) => v.trim()),
  initialBalanceUsd: z.coerce
    .number()
    .min(0.01, "初始额度必须大于 0")
    .max(9999, "初始额度过大")
    .optional(),
  /**
   * Optional explicit scope set. When omitted (Simple mode in the dialog),
   * the action defaults the token to the SDK bundle alias `["developer:full"]`,
   * preserving byte-for-byte compatibility with the legacy single-value
   * column. Non-empty arrays from Advanced mode are passed through to
   * `createDeveloperToken` directly.
   */
  scopes: z
    .array(z.string().min(1))
    .max(32)
    // NB: annotate the inner callback `: boolean` so TS 5.5 doesn't infer a
    // type predicate here — otherwise zod narrows CreateTokenInput.scopes to
    // (Scope | BundleAlias)[] and breaks form.setValue("scopes", string[]).
    .refine((arr) => arr.every((s): boolean => isScope(s) || isBundleAlias(s)), {
      message: "Unknown scope (must be a canonical scope atom or bundle alias)",
    })
    .optional(),
})

export const RevokeTokenSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  tokenId: z.string().min(1, "Invalid token id"),
})

/** Steam 开关只由管理员操作；这里只允许 bool 切换，具体角色校验在 action 内完成。 */
export const EnableSteamAuthSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  enabled: z.boolean(),
})

export const UpdateSteamConfigSchema = z.object({
  channelId: z.string().uuid("Invalid channel id"),
  appId: z
    .string()
    .min(1, "App ID 不能为空")
    .max(20, "App ID 过长")
    .regex(/^\d+$/, "只允许数字"),
  /** 空字符串/undefined 表示"保持原 key 不变"；非空字符串会被加密写入。 */
  webApiKey: z.string().max(200).optional(),
})

export type UpdateAuthBasicsInput = z.infer<typeof UpdateAuthBasicsSchema>
export type CreateTokenInput = z.infer<typeof CreateTokenSchema>
export type RevokeTokenInput = z.infer<typeof RevokeTokenSchema>
export type EnableSteamAuthInput = z.infer<typeof EnableSteamAuthSchema>
export type UpdateSteamConfigInput = z.infer<typeof UpdateSteamConfigSchema>
