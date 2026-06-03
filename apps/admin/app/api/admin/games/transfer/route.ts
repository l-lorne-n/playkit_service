import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { createAdminAction, createGameTransfer, getGameById } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function POST(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { gameId, toUserId, reason } = await request.json()

    if (!gameId || !toUserId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.GAME_ID_REQUIRED), code: ERROR_CODES.GAME_ID_REQUIRED }, { status: 400 })
    }

    // 检查游戏是否存在
    const game = await getGameById(gameId)
    if (!game) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND), code: ERROR_CODES.GAME_NOT_FOUND }, { status: 404 })
    }

    // 检查是否转移给自己
    if (game.user_id === toUserId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.CANNOT_TRANSFER_GAME_TO_SAME_USER), code: ERROR_CODES.CANNOT_TRANSFER_GAME_TO_SAME_USER }, { status: 400 })
    }

    console.log(`[SERVER] Admin transferring game ${gameId} from ${game.user_id} to ${toUserId} - admin: ${userId}`)

    const transfer = await createGameTransfer(gameId, game.user_id, toUserId, userId, reason)

    await createAdminAction(userId, "game_transfer", "game", gameId, {
      actorRole: userRole,
      fromUserId: game.user_id,
      toUserId,
      reason: reason ?? null,
    })

    return NextResponse.json(transfer)
  } catch (error) {
    console.error("[SERVER] Failed to transfer game:", error)
    await captureApiError(error, "/api/admin/games/transfer", "POST")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_TRANSFER_GAME), code: ERROR_CODES.FAILED_TO_TRANSFER_GAME }, { status: 500 })
  }
}
