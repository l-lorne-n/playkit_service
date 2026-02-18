import { type NextRequest, NextResponse } from "next/server"
import { getGamesByOwner, createGameWithTitle, createLog } from "@/lib/database"
import { requireRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { moderateText } from "@/lib/moderation"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { canManageGame, canDeleteGame } from "@/utils/org-permissions"

export async function POST(request: NextRequest) {
  try {
    const { userId } = await requireRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId } = await getOwnerContext()

    const { name, description } = await request.json()
    if (!name || typeof name !== "string" || !name.trim()) {
      console.error(`[SERVER] Invalid game name provided by user ${userId}`)
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.GAME_NAME_REQUIRED), code: ERROR_CODES.GAME_NAME_REQUIRED }, { status: 400 })
    }

    // 内容审核：检查游戏名称和描述
    const textToModerate = description?.trim()
      ? `${name.trim()} ${description.trim()}`
      : name.trim()

    try {
      const moderationResult = await moderateText(textToModerate)
      if (moderationResult.results[0]?.flagged) {
        console.error(`[SERVER] Game content flagged by moderation for user ${userId}`)
        return NextResponse.json(
          { error: "Game name or description contains inappropriate content", code: ERROR_CODES.MODERATION_FLAGGED },
          { status: 400 }
        )
      }
    } catch (moderationError) {
      console.error("[SERVER] Moderation check failed:", moderationError)
      await captureApiError(moderationError, "/api/games", "POST", { operation: "moderation_check" })
      // 审核服务失败时，继续创建游戏（可根据策略调整）
    }

    // Create game with title, using ownerId for organization/workspace ownership
    const { game } = await createGameWithTitle(
      name.trim(),
      ownerId,           // Organization ID or user ID (workspace owner)
      userId,            // Creator user ID
      description?.trim() || null
    )

    // 记录游戏创建日志
    await createLog({
      userId,
      action: "create_game",
      details: {
        game_id: game.id,
        game_name: game.name,
        description: game.description,
        owner_id: ownerId,
      },
      gameId: game.id,
    })

    return NextResponse.json({ game })
  } catch (error) {
    console.error("[SERVER] Failed to create game:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED }, { status: 403 })
    }
    await captureApiError(error, "/api/games", "POST")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_CREATE_GAME), code: ERROR_CODES.FAILED_TO_CREATE_GAME }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  try {
    const { userId } = await requireRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId, orgRole } = await getOwnerContext()

    // Get games by owner (organization or personal workspace)
    const games = await getGamesByOwner(ownerId)

    // Add permission flags for each game based on org role
    // Also map channel_type to channel for SDK compatibility
    const gamesWithPermissions = games.map((game: any) => ({
      ...game,
      channel: game.channel_type || 'standalone', // Map channel_type to channel, default to standalone
      canEdit: canManageGame(orgRole, game.created_by, userId),
      canDelete: canDeleteGame(orgRole),
    }))

    return NextResponse.json(gamesWithPermissions)
  } catch (error) {
    console.error("[SERVER] Failed to fetch games list:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED }, { status: 403 })
    }
    await captureApiError(error, "/api/games", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_FETCH_GAMES), code: ERROR_CODES.FAILED_TO_FETCH_GAMES }, { status: 500 })
  }
}
