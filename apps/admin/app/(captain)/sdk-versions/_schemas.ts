import { z } from "zod"

const PlatformEnum = z.enum(["javascript", "unity", "godot", "unreal"])
const ChannelEnum = z.string().min(1, "请选择通道")

export const CreateSDKVersionSchema = z.object({
  platform: PlatformEnum,
  version: z.string().min(1, "版本号不能为空").max(64),
  releaseTag: z.string().min(1, "Release Tag 不能为空").max(128),
  channel: ChannelEnum,
  downloadUrl: z.string(),
  changelog: z.string(),
  minEngineVersion: z.string(),
  skipBetaWarning: z.boolean(),
})

export const UpdateSDKVersionSchema = z.object({
  id: z.string().uuid("无效的版本 ID"),
  version: z.string().min(1, "版本号不能为空").max(64),
  releaseTag: z.string().min(1, "Release Tag 不能为空").max(128),
  channel: ChannelEnum,
  downloadUrl: z.string(),
  changelog: z.string(),
  minEngineVersion: z.string(),
})

export const IdOnlySchema = z.object({
  id: z.string().uuid("无效的版本 ID"),
})

export const DeprecateSchema = z.object({
  id: z.string().uuid("无效的版本 ID"),
  deprecationReason: z.string().min(1, "请填写废弃原因"),
})

export type CreateSDKVersionInput = z.infer<typeof CreateSDKVersionSchema>
export type UpdateSDKVersionInput = z.infer<typeof UpdateSDKVersionSchema>
export type IdOnlyInput = z.infer<typeof IdOnlySchema>
export type DeprecateInput = z.infer<typeof DeprecateSchema>
