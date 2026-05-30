"use server"

import { revalidatePath, updateTag } from "next/cache"
import {
  createDefaultModelMapping,
  deleteDefaultModelMapping,
  updateDefaultModelMapping,
} from "@playkit/db"
import {
  CreateDefaultModelSchema,
  DeleteDefaultModelSchema,
  UpdateDefaultModelSchema,
  type CreateDefaultModelInput,
  type DeleteDefaultModelInput,
  type UpdateDefaultModelInput,
} from "./_schemas"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { isActor, requireActorPlatformRole } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

const ADMINS = ["administrator", "super_admin", "creator"] as const

function invalidate() {
  updateTag("default-models")
  revalidatePath("/default-models")
}

export async function createDefaultModelAction(
  input: CreateDefaultModelInput,
): Promise<ActionResult<{ rerouteId: string }>> {
  const actor = await requireActorPlatformRole([...ADMINS])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateDefaultModelSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const mapping = await createDefaultModelMapping(
      data.virtualName,
      data.templateName,
      actor.userId,
      data.reason.trim().length > 0 ? data.reason : undefined,
    )

    await writeAudit(actor, {
      action: "default_model_create",
      targetType: "default_model_mapping",
      targetId: mapping.id,
      details: {
        virtualName: data.virtualName,
        templateName: data.templateName,
      },
    })

    invalidate()
    return ok({ rerouteId: mapping.id })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.includes("已被占用"))
      return fail("CONFLICT", `虚拟名称 "${data.virtualName}" 已被占用`)
    if (msg.includes("不存在") || msg.includes("未激活"))
      return fail("NOT_FOUND", `目标模板不存在或未激活`)
    console.error("[ACTION] createDefaultModelAction 失败", err)
    return fail("INTERNAL", "创建默认模型失败")
  }
}

export async function updateDefaultModelAction(
  input: UpdateDefaultModelInput,
): Promise<ActionResult<{ rerouteId: string }>> {
  const actor = await requireActorPlatformRole([...ADMINS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateDefaultModelSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const updated = await updateDefaultModelMapping(
      data.rerouteId,
      data.newTemplateName,
    )

    await writeAudit(actor, {
      action: "default_model_update",
      targetType: "default_model_mapping",
      targetId: data.rerouteId,
      details: { newTemplateName: data.newTemplateName },
    })

    invalidate()
    return ok({ rerouteId: updated.id })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.includes("不存在") || msg.includes("未激活"))
      return fail("NOT_FOUND", "目标模板不存在或未激活")
    console.error("[ACTION] updateDefaultModelAction 失败", err)
    return fail("INTERNAL", "切换模板失败")
  }
}

export async function deleteDefaultModelAction(
  input: DeleteDefaultModelInput,
): Promise<ActionResult<{ rerouteId: string }>> {
  const actor = await requireActorPlatformRole([...ADMINS])
  if (!isActor(actor)) return actor

  const parsed = validate(DeleteDefaultModelSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const ok_ = await deleteDefaultModelMapping(data.rerouteId)
    if (!ok_) return fail("NOT_FOUND", "默认模型映射不存在")

    await writeAudit(actor, {
      action: "default_model_delete",
      targetType: "default_model_mapping",
      targetId: data.rerouteId,
    })

    invalidate()
    return ok({ rerouteId: data.rerouteId })
  } catch (err) {
    console.error("[ACTION] deleteDefaultModelAction 失败", err)
    return fail("INTERNAL", "删除失败")
  }
}
