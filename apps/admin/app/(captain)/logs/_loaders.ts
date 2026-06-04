import "server-only"

import { createClerkClient } from "@clerk/nextjs/server"
import {
  getAdminActions,
  getAllGames,
  getLogs,
  getLogsCount,
  getSystemEvents,
} from "@playkit/db"
import type {
  AdminActionRow,
  AdminActionsResult,
  LogUserInfo,
  SystemEventsResult,
  SystemLogRow,
  SystemLogsResult,
} from "./_types"

const clerk = () =>
  createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY })

async function loadUsers(
  userIds: string[],
): Promise<Record<string, LogUserInfo>> {
  const unique = Array.from(new Set(userIds.filter((id) => Boolean(id))))
  if (unique.length === 0) return {}

  try {
    const cc = clerk()
    const list = await cc.users.getUserList({
      userId: unique,
      limit: unique.length,
    })
    const map: Record<string, LogUserInfo> = {}
    for (const u of list.data) {
      const displayName =
        `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() ||
        u.emailAddresses?.[0]?.emailAddress ||
        u.id
      map[u.id] = {
        id: u.id,
        displayName,
        email: u.emailAddresses?.[0]?.emailAddress ?? null,
        imageUrl: u.imageUrl ?? null,
      }
    }
    return map
  } catch (err) {
    console.error("[LOADER] logs user batch fetch failed", err)
    return {}
  }
}

/** 加载游戏列表（供筛选下拉框使用）。 */
export async function loadGamesList(): Promise<
  Array<{ id: string; name: string }>
> {
  try {
    const { games } = await getAllGames({ page: 1, limit: 1000, search: "" })
    return games.map((g) => ({ id: g.id, name: g.name }))
  } catch (err) {
    console.error("[LOADER] loadGamesList failed", err)
    return []
  }
}

/**
 * 读取系统请求日志（Axiom）。
 *
 * 支持的过滤条件来自 packages/db/src/operations/logs.ts：
 * - gameId
 * - userId
 * - action
 * - limit / offset (分页)
 *
 * 关键字 `search` 在客户端侧对已载入页面再次过滤（action / details 片段）。
 */
export async function listSystemLogs(params: {
  page: number
  pageSize: number
  gameId: string
  userId: string
  action: string
  search: string
}): Promise<SystemLogsResult> {
  const { page, pageSize, gameId, userId, action, search } = params
  const offset = (Math.max(1, page) - 1) * pageSize

  const [logs, total] = await Promise.all([
    getLogs({
      gameId: gameId || undefined,
      userId: userId || undefined,
      action: action || undefined,
      limit: pageSize,
      offset,
    }),
    getLogsCount({
      gameId: gameId || undefined,
      userId: userId || undefined,
      action: action || undefined,
    }),
  ])

  const rows: SystemLogRow[] = logs.map((l) => ({
    id: l.id,
    userId: l.user_id,
    gameId: l.game_id,
    action: l.action,
    details: l.details,
    ipAddress: l.ip_address,
    userAgent: l.user_agent,
    createdAt: l.created_at,
    billedTo: l.billed_to,
    billingMode: l.billing_mode,
  }))

  const filtered = search
    ? rows.filter((r) => {
        const q = search.toLowerCase()
        if (r.action.toLowerCase().includes(q)) return true
        if (r.userId.toLowerCase().includes(q)) return true
        if (r.gameId?.toLowerCase().includes(q)) return true
        if (r.ipAddress?.toLowerCase().includes(q)) return true
        const detailsStr =
          r.details == null ? "" : JSON.stringify(r.details).toLowerCase()
        return detailsStr.includes(q)
      })
    : rows

  const users = await loadUsers(rows.map((r) => r.userId))

  return {
    tab: "system",
    rows: filtered,
    total,
    page,
    pageSize,
    users,
    filters: { gameId, userId, action, search },
  }
}

/**
 * 读取管理员操作记录（Postgres）。
 *
 * 支持的过滤条件来自 packages/db/src/operations/admin.ts：
 * - adminUserId
 * - actionType
 * - targetType
 * - limit / offset (分页)
 */
export async function listAdminActions(params: {
  page: number
  pageSize: number
  adminUserId: string
  actionType: string
  targetType: string
  search: string
}): Promise<AdminActionsResult> {
  const { page, pageSize, adminUserId, actionType, targetType, search } =
    params
  const offset = (Math.max(1, page) - 1) * pageSize

  const actions = await getAdminActions({
    adminUserId: adminUserId || undefined,
    actionType: actionType || undefined,
    targetType: targetType || undefined,
    limit: pageSize,
    offset,
  })

  const rows: AdminActionRow[] = actions.map((a) => ({
    id: a.id,
    adminUserId: a.admin_user_id,
    actionType: a.action_type,
    targetType: a.target_type,
    targetId: a.target_id,
    details: a.details,
    createdAt: a.created_at,
  }))

  const filtered = search
    ? rows.filter((r) => {
        const q = search.toLowerCase()
        if (r.actionType.toLowerCase().includes(q)) return true
        if (r.targetType.toLowerCase().includes(q)) return true
        if (r.targetId.toLowerCase().includes(q)) return true
        if (r.adminUserId.toLowerCase().includes(q)) return true
        const detailsStr =
          r.details == null ? "" : JSON.stringify(r.details).toLowerCase()
        return detailsStr.includes(q)
      })
    : rows

  const users = await loadUsers(rows.map((r) => r.adminUserId))

  return {
    tab: "admin",
    rows: filtered,
    page,
    pageSize,
    users,
    filters: { adminUserId, actionType, targetType, search },
  }
}

/**
 * 读取系统事件（system_events，Postgres）。映射为 AdminActionRow 形状以复用审计列：
 * adminUserId←actor, actionType←event_type, targetType/targetId←target(或 subject)。
 */
export async function listSystemEvents(params: {
  page: number
  pageSize: number
  eventType: string
  subjectUserId: string
  search: string
}): Promise<SystemEventsResult> {
  const { page, pageSize, eventType, subjectUserId, search } = params
  const offset = (Math.max(1, page) - 1) * pageSize

  const events = await getSystemEvents({
    eventType: eventType || undefined,
    subjectUserId: subjectUserId || undefined,
    limit: pageSize,
    offset,
  })

  const rows: AdminActionRow[] = events.map((e) => ({
    id: e.id,
    adminUserId: e.actor,
    actionType: e.event_type,
    targetType: e.target_type ?? "user",
    targetId: e.target_id ?? e.subject_user_id ?? "",
    details: e.details,
    createdAt: e.created_at ?? "",
  }))

  const filtered = search
    ? rows.filter((r) => {
        const q = search.toLowerCase()
        if (r.actionType.toLowerCase().includes(q)) return true
        if (r.targetId.toLowerCase().includes(q)) return true
        if (r.adminUserId.toLowerCase().includes(q)) return true
        const detailsStr =
          r.details == null ? "" : JSON.stringify(r.details).toLowerCase()
        return detailsStr.includes(q)
      })
    : rows

  // 解析 actor + 目标用户（system actor 由 UserChip 渲染为「系统自动化」）。
  const users = await loadUsers([
    ...rows.map((r) => r.adminUserId),
    ...rows.filter((r) => r.targetType === "user").map((r) => r.targetId),
  ])

  return {
    tab: "events",
    rows: filtered,
    page,
    pageSize,
    users,
    filters: { eventType, subjectUserId, search },
  }
}
