import { NextRequest, NextResponse } from "next/server"
import { getGame } from "@/lib/database"
import { getActiveNotificationsForGame } from "@playkit/db/operations/notifications"
import { db } from "@playkit/db"
import { platform_model_templates } from "@playkit/db/schema"
import { eq, sql } from "@playkit/db/orm"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/health?gameId=xxx - 获取游戏健康状态和相关通知
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const gameId = searchParams.get("gameId")

    if (!gameId) {
      return NextResponse.json(
        {
          status: "ok",
          notifications: []
        },
        { status: 200 }
      )
    }

    // 获取游戏信息
    const game = await getGame(gameId)

    if (!game) {
      return NextResponse.json(
        { error: "Game not found" },
        { status: 404 }
      )
    }

    // 获取所有活跃的平台模型名称（新架构下所有游戏都可以使用所有活跃模板）
    const templatesResult = await db
      .selectDistinct({
        model_name: platform_model_templates.model_name,
      })
      .from(platform_model_templates)
      .where(eq(platform_model_templates.is_active, true))

    const gameModelNames = templatesResult.map((row) => row.model_name)

    // 获取匹配的通知
    const notifications = await getActiveNotificationsForGame(
      gameId,
      game.user_id,
      gameModelNames
    )

    // 格式化通知输出（只返回必要的字段）
    const formattedNotifications = notifications.map(notification => ({
      id: notification.id,
      title: notification.title,
      message: notification.message,
      type: notification.type
    }))

    return NextResponse.json({
      status: "ok",
      gameId,
      notifications: formattedNotifications
    })
  } catch (error: any) {
    console.error("[API] Error in health check:", error)
    await captureApiError(error, "/api/health", "GET")
    return NextResponse.json(
      {
        status: "error",
        error: "Failed to perform health check",
        notifications: []
      },
      { status: 500 }
    )
  }
}
