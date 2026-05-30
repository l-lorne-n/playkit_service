"use server"

import { revalidatePath } from "next/cache"
import {
  createNotification,
  deleteNotification,
  getNotificationById,
  toggleNotificationStatus,
  updateNotification,
  type SystemNotification,
} from "@playkit/db"
import {
  CreateNotificationSchema,
  DeleteNotificationSchema,
  ToggleNotificationSchema,
  UpdateNotificationSchema,
  type CreateNotificationInput,
  type DeleteNotificationInput,
  type NotificationConditionsInput,
  type ToggleNotificationInput,
  type UpdateNotificationInput,
} from "./_schemas"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { requireActorPlatformRole, isActor } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"
import type { NotificationConditionsDTO, NotificationRow, NotificationType } from "./_types"

const MANAGERS = ["administrator", "super_admin", "creator"] as const

function normalizeConditions(
  input: NotificationConditionsInput,
): NotificationConditionsDTO {
  const out: NotificationConditionsDTO = {}
  if (input.model_names && input.model_names.length > 0) {
    out.model_names = input.model_names.filter((v) => v.trim().length > 0)
  }
  if (input.game_ids && input.game_ids.length > 0) {
    out.game_ids = input.game_ids.filter((v) => v.trim().length > 0)
  }
  if (input.developer_ids && input.developer_ids.length > 0) {
    out.developer_ids = input.developer_ids.filter((v) => v.trim().length > 0)
  }
  if (input.time_range) {
    const start = input.time_range.start?.trim() ?? ""
    const end = input.time_range.end?.trim() ?? ""
    if (start || end) {
      out.time_range = { start, end }
    }
  }
  return out
}

function toRow(n: SystemNotification): NotificationRow {
  const conditions =
    typeof n.conditions === "object" && n.conditions !== null
      ? (n.conditions as NotificationConditionsDTO)
      : {}
  return {
    id: n.id,
    title: n.title,
    message: n.message,
    type: n.type as NotificationType,
    isActive: Boolean(n.is_active),
    conditions,
    createdBy: n.created_by,
    startTime: n.start_time ?? null,
    endTime: n.end_time ?? null,
    createdAt: n.created_at,
    updatedAt: n.updated_at,
  }
}

export async function createNotificationAction(
  input: CreateNotificationInput,
): Promise<ActionResult<NotificationRow>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateNotificationSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const conditions = normalizeConditions(data.conditions)

  try {
    const created = await createNotification(
      data.title,
      data.message,
      data.type,
      conditions,
      actor.userId,
      data.startTime ?? null,
      data.endTime ?? null,
      data.isActive,
    )

    await writeAudit(actor, {
      action: "notification_create",
      targetType: "notification",
      targetId: created.id,
      details: {
        type: data.type,
        isActive: data.isActive,
        conditions,
      },
    })

    revalidatePath("/notifications")
    return ok(toRow(created))
  } catch (err) {
    console.error("[ACTION] createNotificationAction 失败", err)
    return fail("INTERNAL", "创建通知失败")
  }
}

export async function updateNotificationAction(
  input: UpdateNotificationInput,
): Promise<ActionResult<NotificationRow>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateNotificationSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const existing = await getNotificationById(data.id)
    if (!existing) return fail("NOT_FOUND", "找不到该通知")

    const conditions = normalizeConditions(data.conditions)
    const updated = await updateNotification(data.id, {
      title: data.title,
      message: data.message,
      type: data.type,
      conditions,
      startTime: data.startTime ?? null,
      endTime: data.endTime ?? null,
      isActive: data.isActive,
    })

    if (!updated) return fail("NOT_FOUND", "找不到该通知")

    await writeAudit(actor, {
      action: "notification_update",
      targetType: "notification",
      targetId: data.id,
      details: {
        type: data.type,
        isActive: data.isActive,
        conditions,
      },
    })

    revalidatePath("/notifications")
    return ok(toRow(updated))
  } catch (err) {
    console.error("[ACTION] updateNotificationAction 失败", err)
    return fail("INTERNAL", "更新通知失败")
  }
}

export async function deleteNotificationAction(
  input: DeleteNotificationInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(DeleteNotificationSchema, input)
  if (!parsed.ok) return parsed
  const { id } = parsed.data

  try {
    const success = await deleteNotification(id)
    if (!success) return fail("NOT_FOUND", "找不到该通知")

    await writeAudit(actor, {
      action: "notification_delete",
      targetType: "notification",
      targetId: id,
    })

    revalidatePath("/notifications")
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] deleteNotificationAction 失败", err)
    return fail("INTERNAL", "删除通知失败")
  }
}

export async function toggleNotificationAction(
  input: ToggleNotificationInput,
): Promise<ActionResult<{ id: string; isActive: boolean }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(ToggleNotificationSchema, input)
  if (!parsed.ok) return parsed
  const { id } = parsed.data

  try {
    const updated = await toggleNotificationStatus(id)
    if (!updated) return fail("NOT_FOUND", "找不到该通知")

    await writeAudit(actor, {
      action: updated.is_active ? "notification_activate" : "notification_deactivate",
      targetType: "notification",
      targetId: id,
    })

    revalidatePath("/notifications")
    return ok({ id, isActive: Boolean(updated.is_active) })
  } catch (err) {
    console.error("[ACTION] toggleNotificationAction 失败", err)
    return fail("INTERNAL", "状态切换失败")
  }
}
