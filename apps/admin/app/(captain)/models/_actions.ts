"use server"

import { revalidatePath, updateTag } from "next/cache"
import {
  assignTemplateToGroup,
  createPlatformModelTemplate,
  createProviderGroup,
  createReroute,
  deletePlatformModelTemplate,
  deleteProviderGroup,
  getPlatformModelTemplateById,
  getProviderGroupById,
  isModelNameAvailable,
  permanentlyDeleteProviderGroup,
  removeTemplateFromGroup,
  restoreProviderGroup,
  togglePlatformModelTemplateStatus,
  updatePlatformModelTemplate,
  updateProviderGroup,
  updateTemplateWeight,
} from "@playkit/db"
import {
  AssignTemplateToGroupSchema,
  CreateGroupSchema,
  CreateTemplateSchema,
  DeactivateGroupSchema,
  DeleteGroupSchema,
  DeleteTemplateSchema,
  PromoteToGroupSchema,
  RefreshModelsDevSnapshotSchema,
  RemoveTemplateFromGroupSchema,
  RestoreGroupSchema,
  ToggleGroupActiveSchema,
  ToggleTemplateSchema,
  UpdateGroupSchema,
  UpdateTemplateSchema,
  UpdateTemplateWeightSchema,
  type AssignTemplateToGroupInput,
  type CreateGroupInput,
  type CreateTemplateInput,
  type DeactivateGroupInput,
  type DeleteGroupInput,
  type DeleteTemplateInput,
  type PromoteToGroupInput,
  type RefreshModelsDevSnapshotInput,
  type RemoveTemplateFromGroupInput,
  type RestoreGroupInput,
  type ToggleGroupActiveInput,
  type ToggleTemplateInput,
  type UpdateGroupInput,
  type UpdateTemplateInput,
  type UpdateTemplateWeightInput,
} from "./_schemas"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { isActor, requireActorRole } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

const MAINTAINERS = [
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const
const ADMINS = ["administrator", "super_admin", "creator"] as const

function invalidate() {
  updateTag("models")
  revalidatePath("/models")
}

export async function createModelGroupAction(
  input: CreateGroupInput,
): Promise<ActionResult<{ groupId: string }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateGroupSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const available = await isModelNameAvailable(data.modelName)
    if (!available) return fail("CONFLICT", "模型名称已存在")

    const description = data.description.trim()
    const icon = data.icon.trim()

    const created = await createProviderGroup({
      modelName: data.modelName.trim(),
      modelType: data.modelType,
      description: description.length > 0 ? description : undefined,
      enableFailover: data.enableFailover,
      maxFailoverAttempts: data.maxFailoverAttempts,
      failoverDelayMs: data.failoverDelayMs,
      icon: icon.length > 0 ? icon : undefined,
      supportsImageInput: data.supportsImageInput,
      maxInputImages: data.maxInputImages ?? undefined,
      supportsAudioInput: data.supportsAudioInput,
      maxInputAudios: data.maxInputAudios ?? undefined,
      sizeValidationMode: data.sizeValidationMode,
      sizeValidationMaxWidth: data.sizeValidationMaxWidth ?? undefined,
      sizeValidationMaxHeight: data.sizeValidationMaxHeight ?? undefined,
      sizeValidationMultiplier: data.sizeValidationMultiplier ?? undefined,
      sizeValidationEnum: data.sizeValidationEnum ?? undefined,
      sizeAspectRatioMap: data.sizeAspectRatioMap ?? undefined,
      requiresUnlock: data.requiresUnlock,
      unlockPriceUsd: data.unlockPriceUsd ?? undefined,
    })

    await writeAudit(actor, {
      action: "model_group_create",
      targetType: "model_provider_group",
      targetId: created.id,
      details: {
        modelName: data.modelName,
        modelType: data.modelType,
      },
    })

    invalidate()
    return ok({ groupId: created.id })
  } catch (err) {
    console.error("[ACTION] createModelGroupAction 失败", err)
    return fail("INTERNAL", "创建模型组失败")
  }
}

export async function updateModelGroupAction(
  input: UpdateGroupInput,
): Promise<ActionResult<{ groupId: string }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateGroupSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const existing = await getProviderGroupById(data.groupId)
    if (!existing) return fail("NOT_FOUND", "模型组不存在")

    const newName = data.modelName.trim()
    if (newName !== existing.model_name) {
      const ok_ = await isModelNameAvailable(newName, data.groupId)
      if (!ok_) return fail("CONFLICT", "模型名称已存在")
    }

    const description = data.description.trim()
    const icon = data.icon.trim()

    await updateProviderGroup(data.groupId, {
      modelName: newName,
      modelType: data.modelType,
      description,
      enableFailover: data.enableFailover,
      maxFailoverAttempts: data.maxFailoverAttempts,
      failoverDelayMs: data.failoverDelayMs,
      isVisible: data.isVisible,
      icon: icon.length > 0 ? icon : null,
      supportsImageInput: data.supportsImageInput,
      maxInputImages: data.maxInputImages ?? undefined,
      supportsAudioInput: data.supportsAudioInput,
      maxInputAudios: data.maxInputAudios ?? undefined,
      sizeValidationMode: data.sizeValidationMode,
      sizeValidationMaxWidth: data.sizeValidationMaxWidth ?? undefined,
      sizeValidationMaxHeight: data.sizeValidationMaxHeight ?? undefined,
      sizeValidationMultiplier: data.sizeValidationMultiplier ?? undefined,
      sizeValidationEnum: data.sizeValidationEnum ?? undefined,
      sizeAspectRatioMap: data.sizeAspectRatioMap ?? undefined,
      requiresUnlock: data.requiresUnlock,
      unlockPriceUsd: data.unlockPriceUsd ?? undefined,
    })

    await writeAudit(actor, {
      action: "model_group_update",
      targetType: "model_provider_group",
      targetId: data.groupId,
      details: {
        modelName: newName,
        isVisible: data.isVisible,
      },
    })

    invalidate()
    return ok({ groupId: data.groupId })
  } catch (err) {
    console.error("[ACTION] updateModelGroupAction 失败", err)
    return fail("INTERNAL", "更新模型组失败")
  }
}

export async function toggleModelGroupActiveAction(
  input: ToggleGroupActiveInput,
): Promise<ActionResult<{ groupId: string; isActive: boolean }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(ToggleGroupActiveSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const existing = await getProviderGroupById(data.groupId)
    if (!existing) return fail("NOT_FOUND", "模型组不存在")

    await updateProviderGroup(data.groupId, { isVisible: data.isActive })

    await writeAudit(actor, {
      action: data.isActive ? "model_group_activate" : "model_group_deactivate",
      targetType: "model_provider_group",
      targetId: data.groupId,
      details: { modelName: existing.model_name },
    })

    invalidate()
    return ok({ groupId: data.groupId, isActive: data.isActive })
  } catch (err) {
    console.error("[ACTION] toggleModelGroupActiveAction 失败", err)
    return fail("INTERNAL", "状态更新失败")
  }
}

export async function deactivateGroupAction(
  input: DeactivateGroupInput,
): Promise<ActionResult<{ groupId: string }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(DeactivateGroupSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const existing = await getProviderGroupById(data.groupId)
    if (!existing) return fail("NOT_FOUND", "模型组不存在")

    await deleteProviderGroup(data.groupId)

    if (data.createReroute && data.targetModelName) {
      await createReroute(
        existing.model_name,
        data.targetModelName,
        data.rerouteReason ?? null,
        actor.userId,
        true,
        "temporary",
      )
    }

    await writeAudit(actor, {
      action: "model_group_deactivate",
      targetType: "model_provider_group",
      targetId: data.groupId,
      details: {
        modelName: existing.model_name,
        createdReroute: data.createReroute,
        rerouteTarget: data.targetModelName,
      },
    })

    invalidate()
    revalidatePath("/reroutes")
    return ok({ groupId: data.groupId })
  } catch (err) {
    console.error("[ACTION] deactivateGroupAction 失败", err)
    return fail("INTERNAL", "停用模型组失败")
  }
}

export async function restoreGroupAction(
  input: RestoreGroupInput,
): Promise<ActionResult<{ groupId: string }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(RestoreGroupSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const restored = await restoreProviderGroup(data.groupId)
    if (!restored) return fail("NOT_FOUND", "模型组不存在或未被停用")

    await writeAudit(actor, {
      action: "model_group_restore",
      targetType: "model_provider_group",
      targetId: data.groupId,
      details: { modelName: restored.model_name },
    })

    invalidate()
    return ok({ groupId: data.groupId })
  } catch (err) {
    console.error("[ACTION] restoreGroupAction 失败", err)
    return fail("INTERNAL", "恢复模型组失败")
  }
}

export async function assignTemplateToGroupAction(
  input: AssignTemplateToGroupInput,
): Promise<ActionResult<{ templateId: string }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(AssignTemplateToGroupSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await assignTemplateToGroup(data.templateId, data.groupId, data.weight)

    await writeAudit(actor, {
      action: "template_assign_to_group",
      targetType: "platform_model_template",
      targetId: data.templateId,
      details: { groupId: data.groupId, weight: data.weight },
    })

    invalidate()
    return ok({ templateId: data.templateId })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.includes("不存在") || msg.includes("已被停用"))
      return fail("VALIDATION", msg)
    console.error("[ACTION] assignTemplateToGroupAction 失败", err)
    return fail("INTERNAL", "分配模板到组失败")
  }
}

export async function removeTemplateFromGroupAction(
  input: RemoveTemplateFromGroupInput,
): Promise<ActionResult<{ templateId: string }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(RemoveTemplateFromGroupSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await removeTemplateFromGroup(data.templateId)

    await writeAudit(actor, {
      action: "template_remove_from_group",
      targetType: "platform_model_template",
      targetId: data.templateId,
    })

    invalidate()
    return ok({ templateId: data.templateId })
  } catch (err) {
    console.error("[ACTION] removeTemplateFromGroupAction 失败", err)
    return fail("INTERNAL", "从组中移除模板失败")
  }
}

export async function promoteToGroupAction(
  input: PromoteToGroupInput,
): Promise<ActionResult<{ groupId: string }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(PromoteToGroupSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const available = await isModelNameAvailable(data.modelName)
    if (!available) return fail("CONFLICT", "模型名称已存在")

    const description = data.description.trim()

    const group = await createProviderGroup({
      modelName: data.modelName.trim(),
      modelType: data.modelType,
      description: description.length > 0 ? description : undefined,
    })

    await assignTemplateToGroup(data.templateId, group.id, 100)

    await writeAudit(actor, {
      action: "template_promote_to_group",
      targetType: "model_provider_group",
      targetId: group.id,
      details: {
        modelName: data.modelName,
        templateId: data.templateId,
      },
    })

    invalidate()
    return ok({ groupId: group.id })
  } catch (err) {
    console.error("[ACTION] promoteToGroupAction 失败", err)
    return fail("INTERNAL", "提升为模型组失败")
  }
}

export async function deleteModelGroupAction(
  input: DeleteGroupInput,
): Promise<ActionResult<{ groupId: string }>> {
  const actor = await requireActorRole([...ADMINS])
  if (!isActor(actor)) return actor

  const parsed = validate(DeleteGroupSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const deleted = await permanentlyDeleteProviderGroup(data.groupId)
    if (!deleted) return fail("NOT_FOUND", "模型组不存在")

    await writeAudit(actor, {
      action: "model_group_delete",
      targetType: "model_provider_group",
      targetId: data.groupId,
    })

    invalidate()
    return ok({ groupId: data.groupId })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.includes("需要先停用"))
      return fail("VALIDATION", msg)
    console.error("[ACTION] deleteModelGroupAction 失败", err)
    return fail("INTERNAL", "删除模型组失败")
  }
}

export async function toggleTemplateAction(
  input: ToggleTemplateInput,
): Promise<ActionResult<{ templateId: string; isActive: boolean }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(ToggleTemplateSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await togglePlatformModelTemplateStatus(
      data.templateId,
      data.isActive,
      actor.userId,
    )

    await writeAudit(actor, {
      action: data.isActive ? "template_activate" : "template_deactivate",
      targetType: "platform_model_template",
      targetId: data.templateId,
    })

    invalidate()
    return ok({ templateId: data.templateId, isActive: data.isActive })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.includes("Template not found"))
      return fail("NOT_FOUND", "模板不存在")
    console.error("[ACTION] toggleTemplateAction 失败", err)
    return fail("INTERNAL", "模板状态更新失败")
  }
}

export async function deleteTemplateAction(
  input: DeleteTemplateInput,
): Promise<ActionResult<{ templateId: string }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(DeleteTemplateSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await deletePlatformModelTemplate(data.templateId)

    await writeAudit(actor, {
      action: "template_delete",
      targetType: "platform_model_template",
      targetId: data.templateId,
    })

    invalidate()
    return ok({ templateId: data.templateId })
  } catch (err) {
    console.error("[ACTION] deleteTemplateAction 失败", err)
    return fail("INTERNAL", "删除模板失败")
  }
}

export async function updateTemplateWeightAction(
  input: UpdateTemplateWeightInput,
): Promise<ActionResult<{ templateId: string; weight: number }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateTemplateWeightSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await updateTemplateWeight(data.templateId, data.weight)

    await writeAudit(actor, {
      action: "template_update_weight",
      targetType: "platform_model_template",
      targetId: data.templateId,
      details: { weight: data.weight },
    })

    invalidate()
    return ok({ templateId: data.templateId, weight: data.weight })
  } catch (err) {
    console.error("[ACTION] updateTemplateWeightAction 失败", err)
    return fail("INTERNAL", "权重更新失败")
  }
}

export async function createTemplateAction(
  input: CreateTemplateInput,
): Promise<ActionResult<{ templateId: string }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateTemplateSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  if (data.keyType === "direct" && data.apiKey.trim().length === 0)
    return fail("VALIDATION", "使用直接密钥时必须填写 API Key", {
      apiKey: ["API Key 不能为空"],
    })
  if (data.keyType === "reference" && data.keyReference.trim().length === 0)
    return fail("VALIDATION", "使用密钥库时必须填写密钥引用", {
      keyReference: ["密钥引用不能为空"],
    })

  try {
    const created = await createPlatformModelTemplate({
      modelName: data.modelName,
      correspondingModelName: data.correspondingModelName,
      provider: data.provider,
      baseUrl: data.baseUrl,
      apiKey: data.keyType === "direct" ? data.apiKey : undefined,
      keyReference:
        data.keyType === "reference" ? data.keyReference : undefined,
      usdCostPerCall: data.usdCostPerCall,
      inputCostUsdPerMtok: data.inputCostUsdPerMtok,
      outputCostUsdPerMtok: data.outputCostUsdPerMtok,
      billingEnabled: data.billingEnabled,
      billingMode: data.billingMode,
      modelType: data.modelType,
      modelDescription:
        data.modelDescription.trim().length > 0
          ? data.modelDescription
          : undefined,
      series: data.series,
      icon: data.icon.trim().length > 0 ? data.icon : undefined,
      groupId: data.groupId.length > 0 ? data.groupId : undefined,
      weight: data.weight,
      contextWindow: data.contextWindow ?? undefined,
      maxOutputTokens: data.maxOutputTokens ?? undefined,
      supportsReasoning: data.supportsReasoning,
      supportsToolCall: data.supportsToolCall,
      supportsStructuredOutput: data.supportsStructuredOutput,
      isMultimodalTextModel: data.isMultimodalTextModel,
      isRecommended: data.isRecommended,
      speed: data.speed ?? undefined,
      modelsDevProviderId: data.modelsDevProviderId ?? null,
      modelsDevModelId: data.modelsDevModelId ?? null,
    })

    await writeAudit(actor, {
      action: "template_create",
      targetType: "platform_model_template",
      targetId: created.id,
      details: {
        modelName: data.modelName,
        provider: data.provider,
        modelType: data.modelType,
      },
    })

    invalidate()
    return ok({ templateId: created.id })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.includes("Invalid key reference"))
      return fail("VALIDATION", "密钥引用无效或已禁用")
    console.error("[ACTION] createTemplateAction 失败", err)
    return fail("INTERNAL", "创建模板失败")
  }
}

export async function updateTemplateAction(
  input: UpdateTemplateInput,
): Promise<ActionResult<{ templateId: string }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateTemplateSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  if (data.keyType === "reference" && data.keyReference.trim().length === 0)
    return fail("VALIDATION", "使用密钥库时必须填写密钥引用", {
      keyReference: ["密钥引用不能为空"],
    })

  try {
    await updatePlatformModelTemplate(data.templateId, {
      modelName: data.modelName,
      correspondingModelName: data.correspondingModelName,
      provider: data.provider,
      baseUrl: data.baseUrl,
      keyType: data.keyType,
      apiKey:
        data.keyType === "direct" && data.apiKey.trim().length > 0
          ? data.apiKey
          : undefined,
      keyReference:
        data.keyType === "reference" ? data.keyReference : undefined,
      usdCostPerCall: data.usdCostPerCall,
      inputCostUsdPerMtok: data.inputCostUsdPerMtok,
      outputCostUsdPerMtok: data.outputCostUsdPerMtok,
      billingEnabled: data.billingEnabled,
      billingMode: data.billingMode,
      modelType: data.modelType,
      modelDescription: data.modelDescription,
      series: data.series,
      icon: data.icon.trim().length > 0 ? data.icon : undefined,
      groupId: data.groupId.length > 0 ? data.groupId : null,
      weight: data.weight,
      contextWindow: data.contextWindow ?? undefined,
      maxOutputTokens: data.maxOutputTokens ?? undefined,
      supportsReasoning: data.supportsReasoning,
      supportsToolCall: data.supportsToolCall,
      supportsStructuredOutput: data.supportsStructuredOutput,
      isMultimodalTextModel: data.isMultimodalTextModel,
      isRecommended: data.isRecommended,
      speed: data.speed ?? undefined,
      modelsDevProviderId: data.modelsDevProviderId ?? null,
      modelsDevModelId: data.modelsDevModelId ?? null,
    })

    await writeAudit(actor, {
      action: "template_update",
      targetType: "platform_model_template",
      targetId: data.templateId,
      details: {
        modelName: data.modelName,
        provider: data.provider,
      },
    })

    invalidate()
    return ok({ templateId: data.templateId })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.includes("Invalid key reference"))
      return fail("VALIDATION", "密钥引用无效或已禁用")
    console.error("[ACTION] updateTemplateAction 失败", err)
    return fail("INTERNAL", "更新模板失败")
  }
}

// Matches the `primary` field from /api/admin/models-dev/lookup response (see route.ts).
// Keeps a narrow shape — we don't need the whole MappedModel here.
type UpstreamPrimary = {
  id: string
  providerId: string
  contextWindow: number | null
  maxOutputTokens: number | null
  inputCostPerMtok: number
  outputCostPerMtok: number
  supportsReasoning: boolean
  supportsToolCall: boolean
  supportsStructuredOutput: boolean
  family: string | null
  modalities: { input: string[]; output: string[] }
  knowledge: string | null
  releaseDate: string | null
  lastUpdated: string | null
  attachment: boolean
  temperature: boolean
  openWeights: boolean
}

async function fetchUpstreamByAnchor(
  providerId: string,
  modelId: string,
): Promise<UpstreamPrimary | null> {
  const res = await fetch("https://models.dev/api.json")
  if (!res.ok) throw new Error(`models.dev fetch failed: ${res.status}`)
  const all = (await res.json()) as Record<string, {
    name?: string
    models?: Record<string, {
      id?: string
      family?: string
      modalities?: { input?: string[]; output?: string[] }
      cost?: { input?: number; output?: number }
      limit?: { context?: number; output?: number }
      reasoning?: boolean
      tool_call?: boolean
      structured_output?: boolean
      attachment?: boolean
      temperature?: boolean
      open_weights?: boolean
      knowledge?: string
      release_date?: string
      last_updated?: string
    }>
  }>
  const provider = all[providerId]
  const model = provider?.models?.[modelId]
  if (!provider || !model) return null
  return {
    id: model.id ?? modelId,
    providerId,
    contextWindow: model.limit?.context ?? null,
    maxOutputTokens: model.limit?.output ?? null,
    inputCostPerMtok: model.cost?.input ?? 0,
    outputCostPerMtok: model.cost?.output ?? 0,
    supportsReasoning: model.reasoning ?? false,
    supportsToolCall: model.tool_call ?? false,
    supportsStructuredOutput: model.structured_output ?? false,
    family: model.family ?? null,
    modalities: {
      input: model.modalities?.input ?? ["text"],
      output: model.modalities?.output ?? ["text"],
    },
    knowledge: model.knowledge ?? null,
    releaseDate: model.release_date ?? null,
    lastUpdated: model.last_updated ?? null,
    attachment: model.attachment ?? false,
    temperature: model.temperature ?? false,
    openWeights: model.open_weights ?? false,
  }
}

export async function refreshModelsDevSnapshotAction(
  input: RefreshModelsDevSnapshotInput,
): Promise<ActionResult<{ templateId: string }>> {
  const actor = await requireActorRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(RefreshModelsDevSnapshotSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const template = await getPlatformModelTemplateById(data.templateId)
    if (!template) return fail("NOT_FOUND", "模板不存在")

    const providerId = template.models_dev_provider_id
    const modelId = template.models_dev_model_id
    if (!providerId || !modelId) {
      return fail("VALIDATION", "模板未锚定到 models.dev，请先在编辑页中选择一个上游模型")
    }

    const upstream = await fetchUpstreamByAnchor(providerId, modelId)
    if (!upstream) {
      return fail("NOT_FOUND", `锚定的 models.dev 模型 ${providerId}/${modelId} 已不存在`)
    }

    const snapshot = {
      fetchedAt: new Date().toISOString(),
      providerId,
      modelId,
      data: {
        contextWindow: upstream.contextWindow,
        maxOutputTokens: upstream.maxOutputTokens,
        inputCostPerMtok: upstream.inputCostPerMtok,
        outputCostPerMtok: upstream.outputCostPerMtok,
        supportsReasoning: upstream.supportsReasoning,
        supportsToolCall: upstream.supportsToolCall,
        supportsStructuredOutput: upstream.supportsStructuredOutput,
        family: upstream.family,
        modalities: upstream.modalities,
        knowledge: upstream.knowledge,
        releaseDate: upstream.releaseDate,
        lastUpdated: upstream.lastUpdated,
        attachment: upstream.attachment,
        temperature: upstream.temperature,
        openWeights: upstream.openWeights,
      },
    }

    await updatePlatformModelTemplate(data.templateId, {
      // updatePlatformModelTemplate requires these mirror fields; read from current row.
      modelName: template.model_name,
      correspondingModelName: template.corresponding_model_name,
      provider: template.provider,
      baseUrl: template.base_url,
      usdCostPerCall: Number(template.usd_cost_per_call),
      inputCostUsdPerMtok: Number(template.input_cost_usd_per_mtok),
      outputCostUsdPerMtok: Number(template.output_cost_usd_per_mtok),
      billingEnabled: template.billing_enabled,
      billingMode: template.billing_mode ?? "token",
      modelsDevSnapshot: snapshot,
    })

    await writeAudit(actor, {
      action: "template_refresh_models_dev_snapshot",
      targetType: "platform_model_template",
      targetId: data.templateId,
      details: { providerId, modelId },
    })

    invalidate()
    return ok({ templateId: data.templateId })
  } catch (err) {
    console.error("[ACTION] refreshModelsDevSnapshotAction 失败", err)
    return fail("INTERNAL", "刷新 models.dev 快照失败")
  }
}
