import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getNotificationById, updateNotification, deleteNotification, toggleNotificationStatus, createAdminAction } from "@playkit/db"
import { NotificationConditions } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/admin/notifications/[notificationId] - 获取单个通知
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ notificationId: string }> }
) {
  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])
    const { notificationId } = await params

    const notification = await getNotificationById(notificationId)

    if (!notification) {
      return NextResponse.json({ error: "Notification not found" }, { status: 404 })
    }

    return NextResponse.json(notification)
  } catch (error: any) {
    if (error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }
    console.error("[API] Error fetching notification:", error)
    await captureApiError(error, "/api/admin/notifications/[notificationId]", "GET")
    return NextResponse.json({ error: "Failed to fetch notification" }, { status: 500 })
  }
}

// PUT /api/admin/notifications/[notificationId] - 更新通知
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ notificationId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    const { notificationId } = await params

    const body = await request.json()
    const { title, message, type, conditions, startTime, endTime, isActive, action } = body

    // 如果是切换状态操作
    if (action === "toggle") {
      const notification = await toggleNotificationStatus(notificationId)

      if (!notification) {
        return NextResponse.json({ error: "Notification not found" }, { status: 404 })
      }

      await createAdminAction(userId, "notification_toggle", "notification", notificationId, {
        actorRole: userRole,
        isActive: notification.is_active,
      })

      return NextResponse.json(notification)
    }

    // 常规更新
    const updates: any = {}

    if (title !== undefined) {
      updates.title = title
    }
    if (message !== undefined) {
      updates.message = message
    }
    if (type !== undefined) {
      if (!['info', 'warning', 'error'].includes(type)) {
        return NextResponse.json(
          { error: "Type must be info, warning, or error" },
          { status: 400 }
        )
      }
      updates.type = type
    }
    if (conditions !== undefined) {
      // 验证 conditions - 确保是对象而不是 null
      if (conditions && typeof conditions === 'object') {
        const validConditions: NotificationConditions = {}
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
        updates.conditions = validConditions
      } else {
        // 如果传入 null，设置为空对象
        updates.conditions = {}
      }
    }
    if (startTime !== undefined) {
      updates.startTime = startTime
    }
    if (endTime !== undefined) {
      updates.endTime = endTime
    }
    if (isActive !== undefined) {
      updates.isActive = isActive
    }

    const notification = await updateNotification(notificationId, updates)

    if (!notification) {
      return NextResponse.json({ error: "Notification not found" }, { status: 404 })
    }

    await createAdminAction(userId, "notification_update", "notification", notificationId, {
      actorRole: userRole,
      updatedFields: Object.keys(updates),
    })

    return NextResponse.json(notification)
  } catch (error: any) {
    if (error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }
    console.error("[API] Error updating notification:", error)
    await captureApiError(error, "/api/admin/notifications/[notificationId]", "PUT")
    return NextResponse.json({ error: "Failed to update notification" }, { status: 500 })
  }
}

// DELETE /api/admin/notifications/[notificationId] - 删除通知
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ notificationId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    const { notificationId } = await params

    const success = await deleteNotification(notificationId)

    if (!success) {
      return NextResponse.json({ error: "Notification not found" }, { status: 404 })
    }

    await createAdminAction(userId, "notification_delete", "notification", notificationId, {
      actorRole: userRole,
    })

    return NextResponse.json({ success: true })
  } catch (error: any) {
    if (error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }
    console.error("[API] Error deleting notification:", error)
    await captureApiError(error, "/api/admin/notifications/[notificationId]", "DELETE")
    return NextResponse.json({ error: "Failed to delete notification" }, { status: 500 })
  }
}
