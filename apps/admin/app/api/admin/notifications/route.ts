import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { createNotification, getNotifications, getNotificationStats, createAdminAction } from "@playkit/db"
import { NotificationConditions } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/admin/notifications - 获取所有通知
export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const isActive = searchParams.get("isActive")
    const type = searchParams.get("type") as 'info' | 'warning' | 'error' | null
    const includeStats = searchParams.get("includeStats") === "true"
    const limit = parseInt(searchParams.get("limit") || "100")
    const offset = parseInt(searchParams.get("offset") || "0")

    const filters: any = { limit, offset }

    if (isActive !== null) {
      filters.isActive = isActive === "true"
    }

    if (type && ['info', 'warning', 'error'].includes(type)) {
      filters.type = type
    }

    const notifications = await getNotifications(filters)

    const response: any = { notifications }

    if (includeStats) {
      const stats = await getNotificationStats()
      response.stats = stats
    }

    return NextResponse.json(response)
  } catch (error: any) {
    if (error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }
    console.error("[API] Error fetching notifications:", error)
    await captureApiError(error, "/api/admin/notifications", "GET")
    return NextResponse.json({ error: "Failed to fetch notifications" }, { status: 500 })
  }
}

// POST /api/admin/notifications - 创建新通知
export async function POST(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const body = await request.json()
    const {
      title,
      message,
      type = 'info',
      conditions = {},
      startTime = null,
      endTime = null,
      isActive = true
    } = body

    if (!title || !message) {
      return NextResponse.json(
        { error: "Title and message are required" },
        { status: 400 }
      )
    }

    if (!['info', 'warning', 'error'].includes(type)) {
      return NextResponse.json(
        { error: "Type must be info, warning, or error" },
        { status: 400 }
      )
    }

    // 验证 conditions
    const validConditions: NotificationConditions = {}
    if (conditions && typeof conditions === 'object') {
      if (conditions.model_names && Array.isArray(conditions.model_names)) {
        validConditions.model_names = conditions.model_names
      }
      if (conditions.game_ids && Array.isArray(conditions.game_ids)) {
        validConditions.game_ids = conditions.game_ids
      }
      if (conditions.developer_ids && Array.isArray(conditions.developer_ids)) {
        validConditions.developer_ids = conditions.developer_ids
      }
      if (conditions.time_range && typeof conditions.time_range === 'object') {
        validConditions.time_range = conditions.time_range
      }
    }

    const notification = await createNotification(
      title,
      message,
      type,
      validConditions,
      userId,
      startTime,
      endTime,
      isActive
    )

    await createAdminAction(userId, "notification_create", "notification", notification.id, {
      actorRole: userRole,
      title,
      type,
      isActive,
    })

    return NextResponse.json(notification, { status: 201 })
  } catch (error: any) {
    if (error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }
    console.error("[API] Error creating notification:", error)
    await captureApiError(error, "/api/admin/notifications", "POST")
    return NextResponse.json({ error: "Failed to create notification" }, { status: 500 })
  }
}
