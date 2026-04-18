import "server-only"
import { and, count, eq } from "@playkit/db/orm"
import {
  db,
  getAllGames,
  getModelsWithProvidersForAdmin,
  getNotifications,
  system_notifications,
  type SystemNotification,
} from "@playkit/db"
import type {
  GameOption,
  ModelOption,
  NotificationConditionsDTO,
  NotificationListResult,
  NotificationRow,
  NotificationType,
} from "./_types"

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

export async function listNotifications(params: {
  page: number
  pageSize: number
  isActive?: boolean
  type?: NotificationType
}): Promise<NotificationListResult> {
  const { page, pageSize, isActive, type } = params
  const offset = (Math.max(1, page) - 1) * pageSize

  const rows = await getNotifications({
    isActive,
    type,
    limit: pageSize,
    offset,
  })

  const conditions = []
  if (isActive !== undefined) {
    conditions.push(eq(system_notifications.is_active, isActive))
  }
  if (type) {
    conditions.push(eq(system_notifications.type, type))
  }

  const totalResult = conditions.length > 0
    ? await db
        .select({ value: count() })
        .from(system_notifications)
        .where(and(...conditions))
    : await db.select({ value: count() }).from(system_notifications)

  return {
    rows: rows.map(toRow),
    total: Number(totalResult[0]?.value ?? 0),
  }
}

export async function loadNotificationDropdowns(): Promise<{
  games: GameOption[]
  models: ModelOption[]
}> {
  const [gamesResult, modelsRaw] = await Promise.all([
    getAllGames({ page: 1, limit: 500, search: "" }),
    getModelsWithProvidersForAdmin({ includeDeleted: false }),
  ])

  const games: GameOption[] = gamesResult.games.map((g) => ({
    id: g.id,
    name: g.name,
  }))

  const models: ModelOption[] = modelsRaw.map((m) => ({
    name: m.model_name,
    type: m.model_type,
  }))

  return { games, models }
}
