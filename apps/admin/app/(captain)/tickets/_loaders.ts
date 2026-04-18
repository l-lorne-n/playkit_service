import "server-only"
import {
  db,
  getCategoryMaintainers,
  getTicketCategories,
  getTicketStats,
  getTickets,
  tickets as ticketsTable,
  type CategoryMaintainer,
  type TicketCategory,
  type TicketWithDetails,
} from "@playkit/db"
import { and, count, eq, inArray, sql } from "@playkit/db/orm"
import { createClerkClient } from "@clerk/nextjs/server"
import type {
  CategoryMaintainerRow,
  TicketCategoryRow,
  TicketListResult,
  TicketPriority,
  TicketRow,
  TicketStatsPayload,
  TicketStatus,
  UserMap,
} from "./_types"

const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })

function toTicketRow(t: TicketWithDetails): TicketRow {
  return {
    id: t.id,
    ticketNumber: t.ticket_number,
    title: t.title,
    description: t.description,
    categoryId: t.category_id,
    categoryName: t.category_name ?? null,
    priority: (t.priority ?? "medium") as TicketPriority,
    status: (t.status ?? "open") as TicketStatus,
    submitterId: t.submitter_id,
    submitterEmail: t.submitter_email,
    submitterName: t.submitter_name ?? null,
    assignedTo: t.assigned_to ?? null,
    createdAt: t.created_at,
    updatedAt: t.updated_at,
    replyCount: Number(t.reply_count ?? 0),
  }
}

function toCategoryRow(c: TicketCategory): TicketCategoryRow {
  return {
    id: c.id,
    name: c.name,
    description: c.description ?? null,
    icon: c.icon ?? null,
    color: c.color ?? null,
    sortOrder: Number(c.sort_order ?? 0),
    isActive: Boolean(c.is_active),
  }
}

function toMaintainerRow(m: CategoryMaintainer): CategoryMaintainerRow {
  return {
    id: m.id,
    categoryId: m.category_id,
    userId: m.user_id,
    userEmail: m.user_email,
    userName: m.user_name ?? null,
    createdAt: m.created_at,
  }
}

export async function listTickets(params: {
  page: number
  pageSize: number
  status?: TicketStatus
  categoryId?: string
  search?: string
}): Promise<TicketListResult> {
  const { page, pageSize, status, categoryId, search } = params
  const offset = (Math.max(1, page) - 1) * pageSize

  const raw = await getTickets({
    status: status ? [status] : undefined,
    categoryId: categoryId || undefined,
    limit: pageSize,
    offset,
  })

  // getTickets 不支持搜索，这里做内存过滤（管理员视图行数有限）
  const filtered = search
    ? raw.filter((t) => {
        const q = search.toLowerCase()
        return (
          t.title?.toLowerCase().includes(q) ||
          t.description?.toLowerCase().includes(q) ||
          t.ticket_number?.toLowerCase().includes(q) ||
          t.submitter_email?.toLowerCase().includes(q)
        )
      })
    : raw

  // 总数
  const conds = []
  if (status) conds.push(inArray(ticketsTable.status, [status]))
  if (categoryId) conds.push(eq(ticketsTable.category_id, categoryId))
  const totalResult = conds.length > 0
    ? await db
        .select({ value: count() })
        .from(ticketsTable)
        .where(and(...conds))
    : await db.select({ value: count() }).from(ticketsTable)

  const rows = filtered.map(toTicketRow)

  // 解析指派人信息
  const assignedIds = [
    ...new Set(rows.map((r) => r.assignedTo).filter(Boolean) as string[]),
  ]
  const userMap: UserMap = {}
  if (assignedIds.length > 0) {
    try {
      const users = await clerk.users.getUserList({
        userId: assignedIds,
        limit: assignedIds.length,
      })
      for (const u of users.data) {
        userMap[u.id] = {
          name: u.fullName || u.firstName || u.emailAddresses?.[0]?.emailAddress || u.id,
          email: u.emailAddresses?.[0]?.emailAddress || "",
        }
      }
    } catch {
      // Clerk 查询失败不阻塞列表
    }
  }

  return {
    rows,
    total: Number(totalResult[0]?.value ?? 0),
    userMap,
  }
}

export async function listCategories(): Promise<TicketCategoryRow[]> {
  const categories = await getTicketCategories()
  return categories.map(toCategoryRow)
}

export async function listCategoryMaintainers(
  categoryId: string,
): Promise<CategoryMaintainerRow[]> {
  const rows = await getCategoryMaintainers(categoryId)
  return rows.map(toMaintainerRow)
}

export async function loadTicketStats(): Promise<TicketStatsPayload> {
  const stats = await getTicketStats()

  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)

  const result = await db.execute<{
    today_created: string
    today_resolved: string
    avg_response_time_hours: string | null
  }>(sql`
    SELECT
      COUNT(*) FILTER (WHERE created_at >= ${todayStart.toISOString()}) as today_created,
      COUNT(*) FILTER (WHERE resolved_at >= ${todayStart.toISOString()}) as today_resolved,
      AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600) as avg_response_time_hours
    FROM tickets
    WHERE created_at >= NOW() - INTERVAL '30 days'
  `)

  const row = result.rows[0] ?? {
    today_created: "0",
    today_resolved: "0",
    avg_response_time_hours: null,
  }
  const todayCreated = Number(row.today_created) || 0
  const todayResolved = Number(row.today_resolved) || 0
  const avgResponseTime = Number(row.avg_response_time_hours) || 0
  const satisfactionScore = Math.max(
    1,
    Math.min(5, 5 - (avgResponseTime / 24) * 2),
  )

  return {
    ...stats,
    recentActivity: {
      todayCreated,
      todayResolved,
      avgResponseTime: Math.round(avgResponseTime * 10) / 10,
      satisfactionScore: Math.round(satisfactionScore * 10) / 10,
    },
  }
}

