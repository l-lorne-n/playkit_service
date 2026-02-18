// 支持中心和工单系统数据库操作
import { db } from "../drizzle"
import {
  tickets,
  ticket_replies,
  ticket_categories,
  ticket_category_maintainers,
  ticket_subscriptions
} from "../schema/schema"
import { eq, and, or, desc, sql, isNull, isNotNull, inArray, lt, gte, lte } from "drizzle-orm"

// 类型定义
export interface TicketCategory {
  id: string
  name: string
  description: string | null
  icon: string | null
  color: string | null
  sort_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface CategoryMaintainer {
  id: string
  category_id: string
  user_id: string
  user_email: string
  user_name: string | null
  created_at: string
}

export interface Ticket {
  id: string
  ticket_number: string
  title: string
  description: string
  category_id: string
  priority: 'low' | 'medium' | 'high' | 'urgent'
  status: 'open' | 'pending' | 'in_progress' | 'resolved' | 'closed' | 'expired'
  submitter_id: string
  submitter_email: string
  submitter_name: string | null
  assigned_to: string | null
  assigned_at: string | null
  created_at: string
  updated_at: string
  resolved_at: string | null
  closed_at: string | null
  expired_at: string | null
  last_reply_by: string | null
  last_reply_at: string
  last_submitter_reply_at: string
  tags: string[]
  metadata: Record<string, any>
}

export interface TicketReply {
  id: string
  ticket_id: string
  content: string
  author_id: string
  author_email: string
  author_name: string | null
  author_role: string
  reply_type: string
  attachments: any[]
  is_internal: boolean
  created_at: string
  updated_at: string
  metadata: Record<string, any>
}

export interface TicketWithDetails extends Ticket {
  category?: TicketCategory
  category_name?: string
  category_description?: string | null
  replies?: TicketReply[]
  reply_count?: number
  maintainers?: CategoryMaintainer[]
}

// 工单分类相关函数
export async function getTicketCategories(): Promise<TicketCategory[]> {
  const result = await db
    .select()
    .from(ticket_categories)
    .where(eq(ticket_categories.is_active, true))
    .orderBy(ticket_categories.sort_order, ticket_categories.name)

  return result as TicketCategory[]
}

export async function getCategoryMaintainers(categoryId: string): Promise<CategoryMaintainer[]> {
  const result = await db
    .select()
    .from(ticket_category_maintainers)
    .where(eq(ticket_category_maintainers.category_id, categoryId))
    .orderBy(ticket_category_maintainers.created_at)

  return result as CategoryMaintainer[]
}

export async function addCategoryMaintainer(data: {
  categoryId: string
  userId: string
  userEmail: string
  userName?: string
}): Promise<void> {
  await db
    .insert(ticket_category_maintainers)
    .values({
      category_id: data.categoryId,
      user_id: data.userId,
      user_email: data.userEmail,
      user_name: data.userName || null
    })
    .onConflictDoNothing({
      target: [ticket_category_maintainers.category_id, ticket_category_maintainers.user_id]
    })
}

export async function removeCategoryMaintainer(categoryId: string, userId: string): Promise<void> {
  await db
    .delete(ticket_category_maintainers)
    .where(and(
      eq(ticket_category_maintainers.category_id, categoryId),
      eq(ticket_category_maintainers.user_id, userId)
    ))
}

// 工单相关函数
export async function createTicket(data: {
  title: string
  description: string
  categoryId: string
  priority?: 'low' | 'medium' | 'high' | 'urgent'
  submitterId: string
  submitterEmail: string
  submitterName?: string
  tags?: string[]
  metadata?: Record<string, any>
}): Promise<Ticket> {
  // Generate ticket number: TICKET-YYYYMMDD-XXXXX
  const now = new Date()
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '')
  const randomPart = Math.random().toString(36).substring(2, 7).toUpperCase()
  const ticketNumber = `TICKET-${dateStr}-${randomPart}`

  const result = await db
    .insert(tickets)
    .values({
      ticket_number: ticketNumber,
      title: data.title,
      description: data.description,
      category_id: data.categoryId,
      priority: data.priority || 'medium',
      submitter_id: data.submitterId,
      submitter_email: data.submitterEmail,
      submitter_name: data.submitterName || null,
      tags: data.tags || [],
      metadata: data.metadata || {},
      last_reply_by: data.submitterId
    })
    .returning()

  const ticket = result[0] as Ticket

  // 自动订阅提交者
  await subscribeToTicket(ticket.id, data.submitterId, data.submitterEmail)

  // 订阅所有分类负责人
  const maintainers = await getCategoryMaintainers(data.categoryId)
  for (const maintainer of maintainers) {
    await subscribeToTicket(ticket.id, maintainer.user_id, maintainer.user_email)
  }

  return ticket
}

export async function getTickets(filters: {
  status?: string[]
  categoryId?: string
  submitterId?: string
  assignedTo?: string
  limit?: number
  offset?: number
}): Promise<TicketWithDetails[]> {
  const conditions = []

  if (filters.status && filters.status.length > 0) {
    conditions.push(inArray(tickets.status, filters.status as any[]))
  }

  if (filters.categoryId) {
    conditions.push(eq(tickets.category_id, filters.categoryId))
  }

  if (filters.submitterId) {
    conditions.push(eq(tickets.submitter_id, filters.submitterId))
  }

  if (filters.assignedTo) {
    conditions.push(eq(tickets.assigned_to, filters.assignedTo))
  }

  // Build the query with left join
  const query = db
    .select({
      // Ticket fields
      id: tickets.id,
      ticket_number: tickets.ticket_number,
      title: tickets.title,
      description: tickets.description,
      category_id: tickets.category_id,
      priority: tickets.priority,
      status: tickets.status,
      submitter_id: tickets.submitter_id,
      submitter_email: tickets.submitter_email,
      submitter_name: tickets.submitter_name,
      assigned_to: tickets.assigned_to,
      assigned_at: tickets.assigned_at,
      created_at: tickets.created_at,
      updated_at: tickets.updated_at,
      resolved_at: tickets.resolved_at,
      closed_at: tickets.closed_at,
      expired_at: tickets.expired_at,
      last_reply_by: tickets.last_reply_by,
      last_reply_at: tickets.last_reply_at,
      last_submitter_reply_at: tickets.last_submitter_reply_at,
      tags: tickets.tags,
      metadata: tickets.metadata,
      // Category fields
      category_name: ticket_categories.name,
      category_icon: ticket_categories.icon,
      category_color: ticket_categories.color,
      // Reply count subquery
      reply_count: sql<number>`(SELECT COUNT(*) FROM ${ticket_replies} WHERE ${ticket_replies.ticket_id} = ${tickets.id})`
    })
    .from(tickets)
    .leftJoin(ticket_categories, eq(tickets.category_id, ticket_categories.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(tickets.created_at))
    .limit(filters.limit || 100)
    .offset(filters.offset || 0)

  const result = await query

  return result as any as TicketWithDetails[]
}

export async function getTicketById(ticketId: string): Promise<TicketWithDetails | null> {
  const result = await db
    .select({
      // Ticket fields
      id: tickets.id,
      ticket_number: tickets.ticket_number,
      title: tickets.title,
      description: tickets.description,
      category_id: tickets.category_id,
      priority: tickets.priority,
      status: tickets.status,
      submitter_id: tickets.submitter_id,
      submitter_email: tickets.submitter_email,
      submitter_name: tickets.submitter_name,
      assigned_to: tickets.assigned_to,
      assigned_at: tickets.assigned_at,
      created_at: tickets.created_at,
      updated_at: tickets.updated_at,
      resolved_at: tickets.resolved_at,
      closed_at: tickets.closed_at,
      expired_at: tickets.expired_at,
      last_reply_by: tickets.last_reply_by,
      last_reply_at: tickets.last_reply_at,
      last_submitter_reply_at: tickets.last_submitter_reply_at,
      tags: tickets.tags,
      metadata: tickets.metadata,
      // Category fields
      category_name: ticket_categories.name,
      category_icon: ticket_categories.icon,
      category_color: ticket_categories.color
    })
    .from(tickets)
    .leftJoin(ticket_categories, eq(tickets.category_id, ticket_categories.id))
    .where(eq(tickets.id, ticketId))
    .limit(1)

  if (result.length === 0) return null

  const ticket = result[0] as any as TicketWithDetails

  // 获取回复
  ticket.replies = await getTicketReplies(ticketId)

  // 获取分类负责人
  ticket.maintainers = await getCategoryMaintainers(ticket.category_id)

  return ticket
}

export async function updateTicketStatus(
  ticketId: string,
  status: 'open' | 'pending' | 'in_progress' | 'resolved' | 'closed' | 'expired',
  changedBy: string
): Promise<void> {
  await db
    .update(tickets)
    .set({
      status,
      last_reply_by: changedBy,
      last_reply_at: sql`NOW()`
    })
    .where(eq(tickets.id, ticketId))
}

export async function assignTicket(ticketId: string, assignedTo: string): Promise<void> {
  await db
    .update(tickets)
    .set({
      assigned_to: assignedTo,
      assigned_at: sql`NOW()`
    })
    .where(eq(tickets.id, ticketId))
}

// 工单回复相关函数
export async function createTicketReply(data: {
  ticketId: string
  content: string
  authorId: string
  authorEmail: string
  authorName?: string
  authorRole: string
  replyType?: string
  attachments?: any[]
  isInternal?: boolean
  metadata?: Record<string, any>
}): Promise<TicketReply> {
  const result = await db
    .insert(ticket_replies)
    .values({
      ticket_id: data.ticketId,
      content: data.content,
      author_id: data.authorId,
      author_email: data.authorEmail,
      author_name: data.authorName || null,
      author_role: data.authorRole,
      reply_type: data.replyType || 'comment',
      attachments: data.attachments || [],
      is_internal: data.isInternal || false,
      metadata: data.metadata || {}
    })
    .returning()

  const reply = result[0] as TicketReply

  // 更新工单的最后回复时间和回复者
  const updateFields: any = {
    last_reply_by: data.authorId,
    last_reply_at: sql`NOW()`
  }

  // 如果是提交者回复，更新提交者最后回复时间
  const ticketResult = await db
    .select({ submitter_id: tickets.submitter_id })
    .from(tickets)
    .where(eq(tickets.id, data.ticketId))
    .limit(1)

  if (ticketResult.length > 0 && ticketResult[0].submitter_id === data.authorId) {
    updateFields.last_submitter_reply_at = sql`NOW()`
  }

  await db
    .update(tickets)
    .set(updateFields)
    .where(eq(tickets.id, data.ticketId))

  return reply
}

export async function getTicketReplies(ticketId: string, includeInternal: boolean = false): Promise<TicketReply[]> {
  const conditions = [eq(ticket_replies.ticket_id, ticketId)]

  if (!includeInternal) {
    conditions.push(eq(ticket_replies.is_internal, false))
  }

  const result = await db
    .select()
    .from(ticket_replies)
    .where(and(...conditions))
    .orderBy(ticket_replies.created_at)

  return result as TicketReply[]
}

// 工单订阅相关函数
export async function subscribeToTicket(ticketId: string, userId: string, userEmail: string): Promise<void> {
  await db
    .insert(ticket_subscriptions)
    .values({
      ticket_id: ticketId,
      user_id: userId,
      user_email: userEmail
    })
    .onConflictDoNothing({
      target: [ticket_subscriptions.ticket_id, ticket_subscriptions.user_id]
    })
}

export async function unsubscribeFromTicket(ticketId: string, userId: string): Promise<void> {
  await db
    .delete(ticket_subscriptions)
    .where(and(
      eq(ticket_subscriptions.ticket_id, ticketId),
      eq(ticket_subscriptions.user_id, userId)
    ))
}

export async function getTicketSubscribers(ticketId: string): Promise<{user_id: string, user_email: string}[]> {
  const result = await db
    .select({
      user_id: ticket_subscriptions.user_id,
      user_email: ticket_subscriptions.user_email
    })
    .from(ticket_subscriptions)
    .where(eq(ticket_subscriptions.ticket_id, ticketId))

  return result as {user_id: string, user_email: string}[]
}

// 自动过期工单函数
export async function expireInactiveTickets(daysThreshold: number = 3): Promise<number> {
  const result = await db
    .update(tickets)
    .set({
      status: 'expired',
      expired_at: sql`NOW()`
    })
    .where(and(
      inArray(tickets.status, ['open', 'pending', 'in_progress']),
      lt(tickets.last_submitter_reply_at, sql`NOW() - INTERVAL '${sql.raw(daysThreshold.toString())} days'`)
    ))
    .returning({ id: tickets.id })

  return result.length
}

// 统计相关函数
export async function getTicketStats(filters?: {
  categoryId?: string
  submitterId?: string
  assignedTo?: string
  dateFrom?: string
  dateTo?: string
}): Promise<{
  total: number
  byStatus: Record<string, number>
  byCategory: Record<string, number>
  byPriority: Record<string, number>
}> {
  const conditions = []

  if (filters?.categoryId) {
    conditions.push(eq(tickets.category_id, filters.categoryId))
  }

  if (filters?.submitterId) {
    conditions.push(eq(tickets.submitter_id, filters.submitterId))
  }

  if (filters?.assignedTo) {
    conditions.push(eq(tickets.assigned_to, filters.assignedTo))
  }

  if (filters?.dateFrom) {
    conditions.push(gte(tickets.created_at, filters.dateFrom))
  }

  if (filters?.dateTo) {
    conditions.push(lte(tickets.created_at, filters.dateTo))
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined

  // 总数统计
  const totalResult = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(tickets)
    .where(whereClause)

  // 按状态统计
  const statusResult = await db
    .select({
      status: tickets.status,
      count: sql<number>`COUNT(*)`
    })
    .from(tickets)
    .where(whereClause)
    .groupBy(tickets.status)

  // 按分类统计
  const categoryResult = await db
    .select({
      name: ticket_categories.name,
      count: sql<number>`COUNT(*)`
    })
    .from(tickets)
    .leftJoin(ticket_categories, eq(tickets.category_id, ticket_categories.id))
    .where(whereClause)
    .groupBy(ticket_categories.name)

  // 按优先级统计
  const priorityResult = await db
    .select({
      priority: tickets.priority,
      count: sql<number>`COUNT(*)`
    })
    .from(tickets)
    .where(whereClause)
    .groupBy(tickets.priority)

  return {
    total: Number(totalResult[0]?.count || 0),
    byStatus: statusResult.reduce((acc, row) => {
      if (row.status) acc[row.status] = Number(row.count)
      return acc
    }, {} as Record<string, number>),
    byCategory: categoryResult.reduce((acc, row) => {
      acc[row.name || 'Unknown'] = Number(row.count)
      return acc
    }, {} as Record<string, number>),
    byPriority: priorityResult.reduce((acc, row) => {
      if (row.priority) acc[row.priority] = Number(row.count)
      return acc
    }, {} as Record<string, number>)
  }
}
