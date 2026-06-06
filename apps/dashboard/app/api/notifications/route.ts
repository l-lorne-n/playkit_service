import { NextRequest, NextResponse } from "next/server"
import { getGameById } from "@playkit/db"
import { getActiveNotificationsForGame } from "@playkit/db/operations/notifications"
import { ALL_MODELS } from "@playkit/db/model-catalog"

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

    // Stage 5: model list comes from the in-process catalog.
    const gameModelNames = ALL_MODELS.map((m) => m.modelName)

    const notifications = await getActiveNotificationsForGame(
      gameId,
      game.owner_id,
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
