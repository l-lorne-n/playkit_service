import { NextRequest, NextResponse } from "next/server"
import { getGameById } from "@playkit/db"
import { getActiveNotificationsForGame } from "@playkit/db/operations/notifications"
import { db } from "@playkit/db"
import { platform_model_templates } from "@playkit/db/schema"
import { eq } from "@playkit/db/orm"

/**
 * GET /api/notifications?gameId=xxx
 * Returns active notifications for a game (used by game-notifications-alert)
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const gameId = searchParams.get("gameId")

    if (!gameId) {
      return NextResponse.json({ notifications: [] })
    }

    const game = await getGameById(gameId)
    if (!game) {
      return NextResponse.json({ notifications: [] })
    }

    // Get all active platform model names
    const templatesResult = await db
      .selectDistinct({ model_name: platform_model_templates.model_name })
      .from(platform_model_templates)
      .where(eq(platform_model_templates.is_active, true))

    const gameModelNames = templatesResult.map((row) => row.model_name)

    const notifications = await getActiveNotificationsForGame(
      gameId,
      game.user_id,
      gameModelNames
    )

    return NextResponse.json({
      notifications: notifications.map(n => ({
        id: n.id,
        title: n.title,
        message: n.message,
        type: n.type,
      })),
    })
  } catch (error) {
    console.error("[dashboard] Error fetching notifications:", error)
    return NextResponse.json({ notifications: [] })
  }
}
