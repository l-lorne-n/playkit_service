"use server"

import { revalidatePath } from "next/cache"
import { createClerkClient } from "@clerk/nextjs/server"
import {
  addCategoryMaintainer,
  assignTicket,
  createTicketReply,
  expireInactiveTickets,
  getTicketById,
  removeCategoryMaintainer,
  updateTicketStatus,
} from "@playkit/db"
import {
  AddCategoryMaintainerSchema,
  AssignTicketSchema,
  ExpireInactiveSchema,
  RemoveCategoryMaintainerSchema,
  UpdateTicketStatusSchema,
  type AddCategoryMaintainerInput,
  type AssignTicketInput,
  type ExpireInactiveInput,
  type RemoveCategoryMaintainerInput,
  type UpdateTicketStatusInput,
} from "./_schemas"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { requireActorPlatformRole, isActor } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

const MANAGERS = ["administrator", "super_admin", "creator"] as const

const clerk = () =>
  createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })

export async function assignTicketAction(
  input: AssignTicketInput,
): Promise<ActionResult<{ ticketId: string; assignedTo: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(AssignTicketSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const ticket = await getTicketById(data.ticketId)
    if (!ticket) return fail("NOT_FOUND", "找不到该工单")

    await assignTicket(data.ticketId, data.assignedTo)

    // 同旧 API：创建一条内部系统回复，记录指派动作
    let actorEmail = ""
    let actorName = ""
    try {
      const u = await clerk().users.getUser(actor.userId)
      actorEmail = u.emailAddresses?.[0]?.emailAddress ?? ""
      actorName = u.fullName || u.firstName || ""
    } catch {
      // Clerk 查询失败不影响指派主流程
    }

    await createTicketReply({
      ticketId: data.ticketId,
      content: "工单已被指派给负责人处理",
      authorId: actor.userId,
      authorEmail: actorEmail,
      authorName: actorName,
      authorRole: "admin",
      replyType: "assignment_change",
      isInternal: true,
    })

    await writeAudit(actor, {
      action: "ticket_assign",
      targetType: "ticket",
      targetId: data.ticketId,
      details: {
        ticketNumber: ticket.ticket_number,
        assignedTo: data.assignedTo,
        previousAssignee: ticket.assigned_to ?? null,
      },
    })

    revalidatePath("/tickets")
    return ok({ ticketId: data.ticketId, assignedTo: data.assignedTo })
  } catch (err) {
    console.error("[ACTION] assignTicketAction 失败", err)
    return fail("INTERNAL", "指派失败")
  }
}

export async function updateTicketStatusAction(
  input: UpdateTicketStatusInput,
): Promise<ActionResult<{ ticketId: string; status: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateTicketStatusSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const ticket = await getTicketById(data.ticketId)
    if (!ticket) return fail("NOT_FOUND", "找不到该工单")

    await updateTicketStatus(data.ticketId, data.status, actor.userId)

    await writeAudit(actor, {
      action: "ticket_status_update",
      targetType: "ticket",
      targetId: data.ticketId,
      details: {
        ticketNumber: ticket.ticket_number,
        fromStatus: ticket.status,
        toStatus: data.status,
      },
    })

    revalidatePath("/tickets")
    return ok({ ticketId: data.ticketId, status: data.status })
  } catch (err) {
    console.error("[ACTION] updateTicketStatusAction 失败", err)
    return fail("INTERNAL", "状态更新失败")
  }
}

export async function addCategoryMaintainerAction(
  input: AddCategoryMaintainerInput,
): Promise<ActionResult<{ categoryId: string; userEmail: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(AddCategoryMaintainerSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    // 通过 Clerk 查找该邮箱对应的用户
    const cc = clerk()
    const list = await cc.users.getUserList({
      emailAddress: [data.userEmail],
      limit: 1,
    })
    const user = list.data[0]
    if (!user) {
      return fail("NOT_FOUND", "未找到该邮箱对应的用户")
    }

    const resolvedName =
      data.userName?.trim() ||
      user.fullName ||
      user.firstName ||
      null

    await addCategoryMaintainer({
      categoryId: data.categoryId,
      userId: user.id,
      userEmail: data.userEmail,
      userName: resolvedName ?? undefined,
    })

    await writeAudit(actor, {
      action: "ticket_category_maintainer_add",
      targetType: "ticket_category",
      targetId: data.categoryId,
      details: {
        userId: user.id,
        userEmail: data.userEmail,
      },
    })

    revalidatePath("/tickets")
    return ok({ categoryId: data.categoryId, userEmail: data.userEmail })
  } catch (err) {
    console.error("[ACTION] addCategoryMaintainerAction 失败", err)
    return fail("INTERNAL", "添加负责人失败")
  }
}

export async function removeCategoryMaintainerAction(
  input: RemoveCategoryMaintainerInput,
): Promise<ActionResult<{ categoryId: string; userId: string }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(RemoveCategoryMaintainerSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    await removeCategoryMaintainer(data.categoryId, data.userId)

    await writeAudit(actor, {
      action: "ticket_category_maintainer_remove",
      targetType: "ticket_category",
      targetId: data.categoryId,
      details: { userId: data.userId },
    })

    revalidatePath("/tickets")
    return ok({ categoryId: data.categoryId, userId: data.userId })
  } catch (err) {
    console.error("[ACTION] removeCategoryMaintainerAction 失败", err)
    return fail("INTERNAL", "移除负责人失败")
  }
}

export async function expireInactiveTicketsAction(
  input: ExpireInactiveInput,
): Promise<ActionResult<{ expiredCount: number }>> {
  const actor = await requireActorPlatformRole([...MANAGERS])
  if (!isActor(actor)) return actor

  const parsed = validate(ExpireInactiveSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const expiredCount = await expireInactiveTickets(data.days)

    await writeAudit(actor, {
      action: "ticket_expire_inactive",
      targetType: "ticket",
      targetId: "batch",
      details: { days: data.days, expiredCount },
    })

    revalidatePath("/tickets")
    return ok({ expiredCount })
  } catch (err) {
    console.error("[ACTION] expireInactiveTicketsAction 失败", err)
    return fail("INTERNAL", "批量过期失败")
  }
}
