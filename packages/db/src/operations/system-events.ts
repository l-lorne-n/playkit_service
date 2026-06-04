// 系统事件（system-initiated，非员工操作）。与 admin_actions（员工审计）分开。
import { and, desc, eq } from "drizzle-orm"
import { db } from "../drizzle"
import { system_events } from "../schema/schema"

export interface SystemEvent {
  id: string
  event_type: string
  actor: string
  subject_user_id: string | null
  target_type: string | null
  target_id: string | null
  details: any
  created_at: string | null
}

/**
 * 记录一条系统事件。失败不抛错——审计性记录不应阻断主流程。
 */
export async function recordSystemEvent(input: {
  eventType: string
  subjectUserId?: string | null
  actor?: string
  targetType?: string | null
  targetId?: string | null
  details?: any
}): Promise<void> {
  try {
    await db.insert(system_events).values({
      event_type: input.eventType,
      actor: input.actor ?? "system",
      subject_user_id: input.subjectUserId ?? null,
      target_type: input.targetType ?? null,
      target_id: input.targetId ?? null,
      details: input.details ?? null,
    })
  } catch (err) {
    console.error("[DB] recordSystemEvent failed:", err)
  }
}

export async function getSystemEvents(filters: {
  eventType?: string
  subjectUserId?: string
  limit?: number
  offset?: number
}): Promise<SystemEvent[]> {
  const { eventType, subjectUserId, limit = 50, offset = 0 } = filters
  const conditions = []
  if (eventType) conditions.push(eq(system_events.event_type, eventType))
  if (subjectUserId) conditions.push(eq(system_events.subject_user_id, subjectUserId))

  const rows = await db
    .select()
    .from(system_events)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(system_events.created_at))
    .limit(limit)
    .offset(offset)

  return rows as SystemEvent[]
}
