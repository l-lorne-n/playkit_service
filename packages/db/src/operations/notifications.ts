// 系统通知相关功能
import { eq, and, or, desc, sql as drizzleSql, lte, gte, count } from "drizzle-orm"
import { db } from "../drizzle"
import { system_notifications } from "../schema/schema"
import { SystemNotification, NotificationConditions } from "../types"

// 创建通知
export async function createNotification(
  title: string,
  message: string,
  type: 'info' | 'warning' | 'error',
  conditions: NotificationConditions,
  createdBy: string,
  startTime: string | null = null,
  endTime: string | null = null,
  isActive: boolean = true
): Promise<SystemNotification> {
  const result = await db
    .insert(system_notifications)
    .values({
      title,
      message,
      type,
      conditions: conditions as any,
      created_by: createdBy,
      start_time: startTime,
      end_time: endTime,
      is_active: isActive,
      updated_at: drizzleSql`NOW()`,
    })
    .returning()

  const notification = result[0]
  return {
    ...notification,
    conditions: typeof notification.conditions === 'string'
      ? JSON.parse(notification.conditions)
      : (notification.conditions || {})
  } as SystemNotification
}

// 获取所有通知
export async function getNotifications(filters?: {
  isActive?: boolean
  type?: 'info' | 'warning' | 'error'
  limit?: number
  offset?: number
}): Promise<SystemNotification[]> {
  const { isActive, type, limit = 100, offset = 0 } = filters || {}

  const conditions = []

  if (isActive !== undefined) {
    conditions.push(eq(system_notifications.is_active, isActive))
  }

  if (type) {
    conditions.push(eq(system_notifications.type, type))
  }

  const query = db
    .select()
    .from(system_notifications)
    .orderBy(desc(system_notifications.created_at))
    .limit(limit)
    .offset(offset)

  const result = conditions.length > 0
    ? await query.where(and(...conditions))
    : await query

  return result.map(notification => ({
    ...notification,
    conditions: typeof notification.conditions === 'string'
      ? JSON.parse(notification.conditions)
      : (notification.conditions || {})
  })) as SystemNotification[]
}

// 获取单个通知
export async function getNotificationById(id: string): Promise<SystemNotification | null> {
  const result = await db
    .select()
    .from(system_notifications)
    .where(eq(system_notifications.id, id))

  if (result.length === 0) return null

  const notification = result[0]
  return {
    ...notification,
    conditions: typeof notification.conditions === 'string'
      ? JSON.parse(notification.conditions)
      : (notification.conditions || {})
  } as SystemNotification
}

// 获取活跃的通知（用于游戏健康检查）
export async function getActiveNotificationsForGame(
  gameId: string,
  developerId: string,
  gameModelNames: string[]
): Promise<SystemNotification[]> {
  const now = new Date().toISOString()

  // 获取所有活跃的通知
  const result = await db
    .select()
    .from(system_notifications)
    .where(
      and(
        eq(system_notifications.is_active, true),
        or(
          drizzleSql`${system_notifications.start_time} IS NULL`,
          lte(system_notifications.start_time, now)
        ),
        or(
          drizzleSql`${system_notifications.end_time} IS NULL`,
          gte(system_notifications.end_time, now)
        )
      )
    )
    .orderBy(desc(system_notifications.created_at))

  const notifications = result.map(notification => ({
    ...notification,
    conditions: typeof notification.conditions === 'string'
      ? JSON.parse(notification.conditions)
      : (notification.conditions || {})
  })) as SystemNotification[]

  // 在应用层过滤匹配条件
  return notifications.filter(notification => {
    const conditions = notification.conditions

    // 检查是否有有效的条件（排除空的 time_range）
    const hasGameIds = conditions.game_ids && conditions.game_ids.length > 0
    const hasDeveloperIds = conditions.developer_ids && conditions.developer_ids.length > 0
    const hasModelNames = conditions.model_names && conditions.model_names.length > 0

    // 如果没有任何业务条件，则为全局通知（对所有游戏显示）
    if (!hasGameIds && !hasDeveloperIds && !hasModelNames) {
      return true
    }

    // 有条件时，检查是否匹配任一条件（OR 关系）
    let matches = false

    // 检查游戏ID
    if (hasGameIds && conditions.game_ids!.includes(gameId)) {
      matches = true
    }

    // 检查开发者ID
    if (hasDeveloperIds && conditions.developer_ids!.includes(developerId)) {
      matches = true
    }

    // 检查模型名称（游戏使用的任一模型匹配即可）
    if (hasModelNames && gameModelNames.length > 0) {
      const hasMatchingModel = gameModelNames.some(modelName =>
        conditions.model_names!.includes(modelName)
      )
      if (hasMatchingModel) {
        matches = true
      }
    }

    // 时间范围已在SQL查询中处理，这里只需处理业务条件
    // 逻辑：满足时间范围 AND 满足任一业务条件（或无业务条件）
    return matches
  })
}

// 更新通知
export async function updateNotification(
  id: string,
  updates: {
    title?: string
    message?: string
    type?: 'info' | 'warning' | 'error'
    conditions?: NotificationConditions
    startTime?: string | null
    endTime?: string | null
    isActive?: boolean
  }
): Promise<SystemNotification | null> {
  const { title, message, type, conditions, startTime, endTime, isActive } = updates

  const updateData: any = {}

  if (title !== undefined) {
    updateData.title = title
  }
  if (message !== undefined) {
    updateData.message = message
  }
  if (type !== undefined) {
    updateData.type = type
  }
  if (conditions !== undefined) {
    updateData.conditions = conditions
  }
  if (startTime !== undefined) {
    updateData.start_time = startTime
  }
  if (endTime !== undefined) {
    updateData.end_time = endTime
  }
  if (isActive !== undefined) {
    updateData.is_active = isActive
  }

  if (Object.keys(updateData).length === 0) {
    return await getNotificationById(id)
  }

  // 添加 updated_at
  updateData.updated_at = drizzleSql`NOW()`

  const result = await db
    .update(system_notifications)
    .set(updateData)
    .where(eq(system_notifications.id, id))
    .returning()

  if (!result || result.length === 0) {
    return null
  }

  const notification = result[0]
  return {
    ...notification,
    conditions: typeof notification.conditions === 'string'
      ? JSON.parse(notification.conditions)
      : (notification.conditions || {})
  } as SystemNotification
}

// 删除通知
export async function deleteNotification(id: string): Promise<boolean> {
  const result = await db
    .delete(system_notifications)
    .where(eq(system_notifications.id, id))
    .returning({ id: system_notifications.id })

  return result.length > 0
}

// 切换通知的激活状态
export async function toggleNotificationStatus(id: string): Promise<SystemNotification | null> {
  const result = await db
    .update(system_notifications)
    .set({
      is_active: drizzleSql`NOT ${system_notifications.is_active}`,
      updated_at: drizzleSql`NOW()`,
    })
    .where(eq(system_notifications.id, id))
    .returning()

  if (result.length === 0) return null

  const notification = result[0]
  return {
    ...notification,
    conditions: typeof notification.conditions === 'string'
      ? JSON.parse(notification.conditions)
      : (notification.conditions || {})
  } as SystemNotification
}

// 获取通知统计信息
export async function getNotificationStats(): Promise<{
  totalNotifications: number
  activeNotifications: number
  inactiveNotifications: number
  byType: {
    info: number
    warning: number
    error: number
  }
}> {
  const totalResult = await db
    .select({ count: count() })
    .from(system_notifications)

  const activeResult = await db
    .select({ count: count() })
    .from(system_notifications)
    .where(eq(system_notifications.is_active, true))

  const inactiveResult = await db
    .select({ count: count() })
    .from(system_notifications)
    .where(eq(system_notifications.is_active, false))

  const infoResult = await db
    .select({ count: count() })
    .from(system_notifications)
    .where(eq(system_notifications.type, 'info'))

  const warningResult = await db
    .select({ count: count() })
    .from(system_notifications)
    .where(eq(system_notifications.type, 'warning'))

  const errorResult = await db
    .select({ count: count() })
    .from(system_notifications)
    .where(eq(system_notifications.type, 'error'))

  return {
    totalNotifications: Number(totalResult[0]?.count || 0),
    activeNotifications: Number(activeResult[0]?.count || 0),
    inactiveNotifications: Number(inactiveResult[0]?.count || 0),
    byType: {
      info: Number(infoResult[0]?.count || 0),
      warning: Number(warningResult[0]?.count || 0),
      error: Number(errorResult[0]?.count || 0),
    }
  }
}
