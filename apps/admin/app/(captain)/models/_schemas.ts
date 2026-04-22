import { z } from "zod"

const ModelTypeEnum = z.enum(["text", "image", "transcription", "3d"])

const GroupSizeValidationModeEnum = z.enum([
  "free",
  "max",
  "multiplier",
  "enum",
  "aspectRatio",
])

export const CreateGroupSchema = z.object({
  modelName: z
    .string()
    .min(1, "模型名称不能为空")
    .max(128, "名称过长"),
  modelType: ModelTypeEnum,
  description: z.string().max(5000),
  enableFailover: z.boolean(),
  maxFailoverAttempts: z.coerce.number().int().min(1).max(10),
  failoverDelayMs: z.coerce.number().int().min(0).max(5000),
  icon: z.string().max(500),
  supportsImageInput: z.boolean(),
  maxInputImages: z.coerce.number().int().min(1).max(50).nullable(),
  supportsAudioInput: z.boolean(),
  maxInputAudios: z.coerce.number().int().min(1).max(50).nullable(),
  sizeValidationMode: GroupSizeValidationModeEnum,
  sizeValidationMaxWidth: z.coerce.number().int().min(1).nullable(),
  sizeValidationMaxHeight: z.coerce.number().int().min(1).nullable(),
  sizeValidationMultiplier: z.coerce.number().int().min(1).nullable(),
  sizeValidationEnum: z.array(z.string()).nullable(),
  sizeAspectRatioMap: z.record(z.string(), z.string()).nullable(),
  requiresUnlock: z.boolean(),
  unlockPriceUsd: z.string().nullable(),
})

export const UpdateGroupSchema = z.object({
  groupId: z.string().uuid("无效的模型组 ID"),
  modelName: z.string().min(1).max(128),
  modelType: ModelTypeEnum,
  description: z.string().max(5000),
  enableFailover: z.boolean(),
  maxFailoverAttempts: z.coerce.number().int().min(1).max(10),
  failoverDelayMs: z.coerce.number().int().min(0).max(5000),
  isActive: z.boolean(),
  isVisible: z.boolean(),
  icon: z.string().max(500),
  supportsImageInput: z.boolean(),
  maxInputImages: z.coerce.number().int().min(1).max(50).nullable(),
  supportsAudioInput: z.boolean(),
  maxInputAudios: z.coerce.number().int().min(1).max(50).nullable(),
  sizeValidationMode: GroupSizeValidationModeEnum,
  sizeValidationMaxWidth: z.coerce.number().int().min(1).nullable(),
  sizeValidationMaxHeight: z.coerce.number().int().min(1).nullable(),
  sizeValidationMultiplier: z.coerce.number().int().min(1).nullable(),
  sizeValidationEnum: z.array(z.string()).nullable(),
  sizeAspectRatioMap: z.record(z.string(), z.string()).nullable(),
  requiresUnlock: z.boolean(),
  unlockPriceUsd: z.string().nullable(),
  fallbackTemplateId: z.string().uuid().nullable(),
})

export const ToggleGroupActiveSchema = z.object({
  groupId: z.string().uuid("无效的模型组 ID"),
  isActive: z.boolean(),
})

export const DeleteGroupSchema = z.object({
  groupId: z.string().uuid("无效的模型组 ID"),
})

export const DeactivateGroupSchema = z.object({
  groupId: z.string().uuid("无效的模型组 ID"),
  createReroute: z.boolean(),
  targetModelName: z.string().max(255).optional(),
  rerouteReason: z.string().max(500).optional(),
})

export const RestoreGroupSchema = z.object({
  groupId: z.string().uuid("无效的模型组 ID"),
})

export const AssignTemplateToGroupSchema = z.object({
  templateId: z.string().uuid("无效的模板 ID"),
  groupId: z.string().uuid("无效的模型组 ID"),
  weight: z.coerce.number().int().min(0).max(1000),
})

export const RemoveTemplateFromGroupSchema = z.object({
  templateId: z.string().uuid("无效的模板 ID"),
})

export const PromoteToGroupSchema = z.object({
  templateId: z.string().uuid("无效的模板 ID"),
  modelName: z.string().min(1, "模型名称不能为空").max(128),
  modelType: ModelTypeEnum,
  description: z.string().max(2000),
})

export const ToggleTemplateSchema = z.object({
  templateId: z.string().uuid("无效的模板 ID"),
  isActive: z.boolean(),
})

export const DeleteTemplateSchema = z.object({
  templateId: z.string().uuid("无效的模板 ID"),
})

export const UpdateTemplateWeightSchema = z.object({
  templateId: z.string().uuid("无效的模板 ID"),
  weight: z.coerce.number().int().min(0).max(1000),
})

const BillingModeEnum = z.enum(["token", "call", "hybrid"])
const KeyTypeEnum = z.enum(["direct", "reference"])

export const CreateTemplateSchema = z.object({
  modelName: z.string().min(1, "模型名称不能为空").max(128),
  correspondingModelName: z.string().min(1, "实际模型名不能为空").max(200),
  provider: z.string().min(1, "请选择 Provider"),
  baseUrl: z.string().max(500),
  modelType: ModelTypeEnum,
  series: z.string().min(1, "请填写系列名（如 gpt-4o、glm-4.5）"),
  keyType: KeyTypeEnum,
  apiKey: z.string(),
  keyReference: z.string(),
  billingEnabled: z.boolean(),
  billingMode: BillingModeEnum,
  usdCostPerCall: z.coerce.number().min(0).max(1000),
  inputCostUsdPerMtok: z.coerce.number().min(0).max(100000),
  outputCostUsdPerMtok: z.coerce.number().min(0).max(100000),
  groupId: z.string(),
  weight: z.coerce.number().int().min(0).max(1000),
  modelDescription: z.string().max(5000),
  icon: z.string().max(500),
  contextWindow: z.coerce.number().int().min(0).nullable(),
  maxOutputTokens: z.coerce.number().int().min(0).nullable(),
  supportsReasoning: z.boolean(),
  supportsToolCall: z.boolean(),
  supportsStructuredOutput: z.boolean(),
  isMultimodalTextModel: z.boolean(),
  isRecommended: z.boolean(),
  speed: z.coerce.number().int().min(1).max(5).nullable(),
  modelsDevProviderId: z.string().max(100).nullable().optional(),
  modelsDevModelId: z.string().max(200).nullable().optional(),
})

export const UpdateTemplateSchema = z.object({
  templateId: z.string().uuid("无效的模板 ID"),
  modelName: z.string().min(1).max(128),
  correspondingModelName: z.string().min(1).max(200),
  provider: z.string().min(1),
  baseUrl: z.string().max(500),
  modelType: ModelTypeEnum,
  series: z.string().min(1),
  keyType: KeyTypeEnum,
  apiKey: z.string(),
  keyReference: z.string(),
  billingEnabled: z.boolean(),
  billingMode: BillingModeEnum,
  usdCostPerCall: z.coerce.number().min(0).max(1000),
  inputCostUsdPerMtok: z.coerce.number().min(0).max(100000),
  outputCostUsdPerMtok: z.coerce.number().min(0).max(100000),
  groupId: z.string(),
  weight: z.coerce.number().int().min(0).max(1000),
  modelDescription: z.string().max(5000),
  icon: z.string().max(500),
  contextWindow: z.coerce.number().int().min(0).nullable(),
  maxOutputTokens: z.coerce.number().int().min(0).nullable(),
  supportsReasoning: z.boolean(),
  supportsToolCall: z.boolean(),
  supportsStructuredOutput: z.boolean(),
  isMultimodalTextModel: z.boolean(),
  isRecommended: z.boolean(),
  speed: z.coerce.number().int().min(1).max(5).nullable(),
  modelsDevProviderId: z.string().max(100).nullable().optional(),
  modelsDevModelId: z.string().max(200).nullable().optional(),
})

// Refresh the models.dev snapshot stored on a template. Requires the template to have both
// anchor columns set (modelsDevProviderId + modelsDevModelId). Server-side action fetches
// upstream and writes models_dev_snapshot.
export const RefreshModelsDevSnapshotSchema = z.object({
  templateId: z.string().uuid("无效的模板 ID"),
})

export type CreateGroupInput = z.infer<typeof CreateGroupSchema>
export type UpdateGroupInput = z.infer<typeof UpdateGroupSchema>
export type ToggleGroupActiveInput = z.infer<typeof ToggleGroupActiveSchema>
export type DeleteGroupInput = z.infer<typeof DeleteGroupSchema>
export type DeactivateGroupInput = z.infer<typeof DeactivateGroupSchema>
export type RestoreGroupInput = z.infer<typeof RestoreGroupSchema>
export type AssignTemplateToGroupInput = z.infer<typeof AssignTemplateToGroupSchema>
export type RemoveTemplateFromGroupInput = z.infer<typeof RemoveTemplateFromGroupSchema>
export type PromoteToGroupInput = z.infer<typeof PromoteToGroupSchema>
export type ToggleTemplateInput = z.infer<typeof ToggleTemplateSchema>
export type DeleteTemplateInput = z.infer<typeof DeleteTemplateSchema>
export type UpdateTemplateWeightInput = z.infer<typeof UpdateTemplateWeightSchema>
export type CreateTemplateInput = z.infer<typeof CreateTemplateSchema>
export type UpdateTemplateInput = z.infer<typeof UpdateTemplateSchema>
export type RefreshModelsDevSnapshotInput = z.infer<typeof RefreshModelsDevSnapshotSchema>
