"use server"

import { revalidatePath, updateTag } from "next/cache"
import {
  createPlatformModelTemplate,
  createProviderGroup,
  deletePlatformModelTemplate,
  deleteProviderGroup,
  getProviderGroupById,
  isModelNameAvailable,
  togglePlatformModelTemplateStatus,
  updatePlatformModelTemplate,
  updateProviderGroup,
  updateTemplateWeight,
} from "@playkit/db"
import {
  CreateGroupSchema,
  CreateTemplateSchema,
  DeleteGroupSchema,
  DeleteTemplateSchema,
  ToggleGroupActiveSchema,
  ToggleTemplateSchema,
  UpdateGroupSchema,
  UpdateTemplateSchema,
  UpdateTemplateWeightSchema,
  type CreateGroupInput,
  type CreateTemplateInput,
  type DeleteGroupInput,
  type DeleteTemplateInput,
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
      isVisible: data.isActive,
      icon: icon.length > 0 ? icon : null,
    })

    await writeAudit(actor, {
      action: "model_group_update",
      targetType: "model_provider_group",
      targetId: data.groupId,
      details: {
        modelName: newName,
        isActive: data.isActive,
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

export async function deleteModelGroupAction(
  input: DeleteGroupInput,
): Promise<ActionResult<{ groupId: string }>> {
  const actor = await requireActorRole([...ADMINS])
  if (!isActor(actor)) return actor

  const parsed = validate(DeleteGroupSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const existing = await getProviderGroupById(data.groupId)
    if (!existing) return fail("NOT_FOUND", "模型组不存在")

    await deleteProviderGroup(data.groupId)

    await writeAudit(actor, {
      action: "model_group_delete",
      targetType: "model_provider_group",
      targetId: data.groupId,
      details: { modelName: existing.model_name },
    })

    invalidate()
    return ok({ groupId: data.groupId })
  } catch (err) {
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
