"use server"

import { revalidatePath } from "next/cache"
import { currentUser } from "@clerk/nextjs/server"
import {
  createTicket,
  createTicketReply,
  getTicketById,
  getTicketReplies,
  updateTicketStatus,
  type TicketReply,
  type TicketWithDetails,
} from "@playkit/db"
import {
  fail,
  isActor,
  ok,
  requireActorRole,
  validate,
  writeAudit,
  type ActionResult,
} from "@playkit/console/server"
import {
  CreateTicketSchema,
  ReplySchema,
  TicketIdSchema,
  type CreateTicketInput,
  type ReplyInput,
  type TicketIdInput,
} from "./_schemas"

const ALLOWED_ROLES = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const

// ---------------------------------------------------------------------------
// createTicketAction
// ---------------------------------------------------------------------------
export async function createTicketAction(
  input: CreateTicketInput,
): Promise<ActionResult<{ id: string; ticketNumber: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateTicketSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const user = await currentUser()
  if (!user) return fail("UNAUTHORIZED", "Cannot resolve user")

  const email =
    user.emailAddresses[0]?.emailAddress ?? `${actor.userId}@unknown`
  const name =
    [user.firstName, user.lastName].filter(Boolean).join(" ") || null

  try {
    const ticket = await createTicket({
      title: data.title,
      description: data.description,
      categoryId: data.categoryId,
      priority: data.priority,
      submitterId: actor.userId,
      submitterEmail: email,
      submitterName: name ?? undefined,
    })

    await writeAudit(actor, {
      action: "ticket_create",
      targetType: "ticket",
      targetId: ticket.id,
      details: { title: data.title, priority: data.priority },
    })

    revalidatePath("/support")
    return ok({ id: ticket.id, ticketNumber: ticket.ticket_number })
  } catch (err) {
    console.error("[ACTION] createTicketAction failed", err)
    return fail("INTERNAL", "Failed to create ticket")
  }
}

// ---------------------------------------------------------------------------
// replyToTicketAction
// ---------------------------------------------------------------------------
export async function replyToTicketAction(
  input: ReplyInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(ReplySchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ticket = await getTicketById(data.ticketId)
  if (!ticket) return fail("NOT_FOUND", "Ticket not found")

  if (ticket.submitter_id !== actor.userId) {
    return fail("FORBIDDEN", "No permission")
  }

  const user = await currentUser()
  if (!user) return fail("UNAUTHORIZED", "Cannot resolve user")

  const email =
    user.emailAddresses[0]?.emailAddress ?? `${actor.userId}@unknown`
  const name =
    [user.firstName, user.lastName].filter(Boolean).join(" ") || null

  try {
    const reply = await createTicketReply({
      ticketId: data.ticketId,
      content: data.content,
      authorId: actor.userId,
      authorEmail: email,
      authorName: name ?? undefined,
      authorRole: actor.role,
    })

    await writeAudit(actor, {
      action: "ticket_reply",
      targetType: "ticket",
      targetId: data.ticketId,
      details: { replyId: reply.id },
    })

    revalidatePath("/support")
    return ok({ id: reply.id })
  } catch (err) {
    console.error("[ACTION] replyToTicketAction failed", err)
    return fail("INTERNAL", "Failed to send reply")
  }
}

// ---------------------------------------------------------------------------
// closeTicketAction
// ---------------------------------------------------------------------------
export async function closeTicketAction(
  input: TicketIdInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(TicketIdSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ticket = await getTicketById(data.ticketId)
  if (!ticket) return fail("NOT_FOUND", "Ticket not found")

  if (ticket.submitter_id !== actor.userId) {
    return fail("FORBIDDEN", "No permission")
  }

  try {
    await updateTicketStatus(data.ticketId, "closed", actor.userId)

    await writeAudit(actor, {
      action: "ticket_close",
      targetType: "ticket",
      targetId: data.ticketId,
    })

    revalidatePath("/support")
    return ok({ id: data.ticketId })
  } catch (err) {
    console.error("[ACTION] closeTicketAction failed", err)
    return fail("INTERNAL", "Failed to close ticket")
  }
}

// ---------------------------------------------------------------------------
// resolveTicketAction (submitter marks their own ticket resolved)
// ---------------------------------------------------------------------------
export async function resolveTicketAction(
  input: TicketIdInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(TicketIdSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ticket = await getTicketById(data.ticketId)
  if (!ticket) return fail("NOT_FOUND", "Ticket not found")

  if (ticket.submitter_id !== actor.userId) {
    return fail("FORBIDDEN", "No permission")
  }

  try {
    await updateTicketStatus(data.ticketId, "resolved", actor.userId)

    await writeAudit(actor, {
      action: "ticket_resolve",
      targetType: "ticket",
      targetId: data.ticketId,
    })

    revalidatePath("/support")
    return ok({ id: data.ticketId })
  } catch (err) {
    console.error("[ACTION] resolveTicketAction failed", err)
    return fail("INTERNAL", "Failed to mark ticket resolved")
  }
}

// ---------------------------------------------------------------------------
// reopenTicketAction
// ---------------------------------------------------------------------------
export async function reopenTicketAction(
  input: TicketIdInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(TicketIdSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ticket = await getTicketById(data.ticketId)
  if (!ticket) return fail("NOT_FOUND", "Ticket not found")

  if (ticket.submitter_id !== actor.userId) {
    return fail("FORBIDDEN", "No permission")
  }

  try {
    await updateTicketStatus(data.ticketId, "open", actor.userId)

    await writeAudit(actor, {
      action: "ticket_reopen",
      targetType: "ticket",
      targetId: data.ticketId,
    })

    revalidatePath("/support")
    return ok({ id: data.ticketId })
  } catch (err) {
    console.error("[ACTION] reopenTicketAction failed", err)
    return fail("INTERNAL", "Failed to reopen ticket")
  }
}

// ---------------------------------------------------------------------------
// loadTicketDetailAction (read-only, used by the detail sheet)
// ---------------------------------------------------------------------------
export async function loadTicketDetailAction(
  input: TicketIdInput,
): Promise<
  ActionResult<{ ticket: TicketWithDetails; replies: TicketReply[] }>
> {
  const actor = await requireActorRole([...ALLOWED_ROLES])
  if (!isActor(actor)) return actor

  const parsed = validate(TicketIdSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  const ticket = await getTicketById(data.ticketId)
  if (!ticket) return fail("NOT_FOUND", "Ticket not found")

  if (ticket.submitter_id !== actor.userId) {
    return fail("FORBIDDEN", "No permission")
  }

  const replies = await getTicketReplies(data.ticketId, false)

  return ok({ ticket, replies })
}
