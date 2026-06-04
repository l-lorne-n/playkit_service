import { NextRequest, NextResponse } from "next/server"
import { getGame } from "@/lib/database"
import { getActiveNotificationsForGame } from "@playkit/db/operations/notifications"
import { ALL_MODELS } from "@playkit/db/model-catalog"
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

    // Stage 5: model list comes from the in-process catalog.
    const gameModelNames = ALL_MODELS.map((m) => m.modelName)

    // 获取匹配的通知
    const notifications = await getActiveNotificationsForGame(
      gameId,
      game.owner_id,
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
