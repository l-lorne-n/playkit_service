"use server"

import { revalidatePath, updateTag } from "next/cache"
import {
  checkRerouteLoop,
  createReroute,
  deleteReroute,
  getRerouteById,
  toggleRerouteStatus,
  updateReroute,
} from "@playkit/db"
import {
  CreateRerouteSchema,
  DeleteRerouteSchema,
  ToggleRerouteSchema,
  UpdateRerouteSchema,
  type CreateRerouteInput,
  type DeleteRerouteInput,
  type ToggleRerouteInput,
  type UpdateRerouteInput,
} from "./_schemas"
import type { RerouteRow } from "./_types"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { isActor, requireActorPlatformRole } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

const MANAGERS = ["administrator", "super_admin", "creator"] as const

function toRow(raw: {
  id: string
  source_model_name: string
  target_model_name: string
  is_active: boolean
  reroute_type: "alias" | "default_models" | "temporary"
  reason: string | null
  created_by: string
  created_at: string
  updated_at: string
}): RerouteRow {
  return {
    id: raw.id,
    sourceModelName: raw.source_model_name,
    targetModelName: raw.target_model_name,
    isActive: raw.is_active,
    rerouteType: raw.reroute_type,
    reason: raw.reason,
    createdBy: raw.created_by,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  }
}

function revalidate(): void {
  updateTag("model-reroutes")
  revalidatePath("/reroutes")
}

export async function createRerouteAction(
  input: CreateRerouteInput,
): Promise<ActionResult<RerouteRow>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateRerouteSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const loopCheck = await checkRerouteLoop(
      data.sourceModelName,
      data.targetModelName,
    )
    if (loopCheck.hasLoop) {
      return fail(
        "VALIDATION",
        `此配置会导致循环解析：${loopCheck.loopPath?.join(" → ") ?? "未知路径"}`,
      )
    }

    const reroute = await createReroute(
      data.sourceModelName,
      data.targetModelName,
      data.reason ? data.reason : null,
      actor.userId,
      data.isActive,
    )

    await writeAudit(actor, {
      action: "model_reroute_create",
      targetType: "model_reroute",
      targetId: reroute.id,
      details: {
        sourceModelName: data.sourceModelName,
        targetModelName: data.targetModelName,
        reason: data.reason || null,
        isActive: data.isActive,
      },
    })

    revalidate()
    return ok(toRow(reroute))
  } catch (err) {
    console.error("[ACTION] createRerouteAction 失败", err)
    return fail("INTERNAL", "创建重路由规则失败")
  }
}

export async function updateRerouteAction(
  input: UpdateRerouteInput,
): Promise<ActionResult<RerouteRow>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateRerouteSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const current = await getRerouteById(data.rerouteId)
    if (!current) return fail("NOT_FOUND", "找不到该规则")

    const loopCheck = await checkRerouteLoop(
      data.sourceModelName,
      data.targetModelName,
      data.rerouteId,
    )
    if (loopCheck.hasLoop) {
      return fail(
        "VALIDATION",
        `此配置会导致循环解析：${loopCheck.loopPath?.join(" → ") ?? "未知路径"}`,
      )
    }

    const updated = await updateReroute(data.rerouteId, {
      sourceModelName: data.sourceModelName,
      targetModelName: data.targetModelName,
      reason: data.reason ? data.reason : null,
      isActive: data.isActive,
    })

    if (!updated) return fail("NOT_FOUND", "找不到该规则")

    await writeAudit(actor, {
      action: "model_reroute_update",
      targetType: "model_reroute",
      targetId: data.rerouteId,
      details: {
        before: {
          sourceModelName: current.source_model_name,
          targetModelName: current.target_model_name,
          isActive: current.is_active,
          reason: current.reason,
        },
        after: {
          sourceModelName: data.sourceModelName,
          targetModelName: data.targetModelName,
          isActive: data.isActive,
          reason: data.reason || null,
        },
      },
    })

    revalidate()
    return ok(toRow(updated))
  } catch (err) {
    console.error("[ACTION] updateRerouteAction 失败", err)
    return fail("INTERNAL", "更新重路由规则失败")
  }
}

export async function toggleRerouteAction(
  input: ToggleRerouteInput,
): Promise<ActionResult<RerouteRow>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(ToggleRerouteSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const current = await getRerouteById(data.rerouteId)
    if (!current) return fail("NOT_FOUND", "找不到该规则")

    const updated = await toggleRerouteStatus(data.rerouteId)
    if (!updated) return fail("NOT_FOUND", "找不到该规则")

    await writeAudit(actor, {
      action: updated.is_active
        ? "model_reroute_activate"
        : "model_reroute_deactivate",
      targetType: "model_reroute",
      targetId: data.rerouteId,
      details: {
        sourceModelName: updated.source_model_name,
        targetModelName: updated.target_model_name,
      },
    })

    revalidate()
    return ok(toRow(updated))
  } catch (err) {
    console.error("[ACTION] toggleRerouteAction 失败", err)
    return fail("INTERNAL", "切换状态失败")
  }
}

export async function deleteRerouteAction(
  input: DeleteRerouteInput,
): Promise<ActionResult<{ rerouteId: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(DeleteRerouteSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const current = await getRerouteById(data.rerouteId)
    if (!current) return fail("NOT_FOUND", "找不到该规则")

    const removed = await deleteReroute(data.rerouteId)
    if (!removed) return fail("NOT_FOUND", "找不到该规则")

    await writeAudit(actor, {
      action: "model_reroute_delete",
      targetType: "model_reroute",
      targetId: data.rerouteId,
      details: {
        sourceModelName: current.source_model_name,
        targetModelName: current.target_model_name,
      },
    })

    revalidate()
    return ok({ rerouteId: data.rerouteId })
  } catch (err) {
    console.error("[ACTION] deleteRerouteAction 失败", err)
    return fail("INTERNAL", "删除重路由规则失败")
  }
}
