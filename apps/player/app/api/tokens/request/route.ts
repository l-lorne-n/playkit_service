import { type NextRequest, NextResponse } from "next/server"
import { currentUser } from "@clerk/nextjs/server"
import { createPlayerToken } from "@playkit/db/operations/tokens"
import { getGameById as getGame } from "@playkit/db/operations/games"
import { createLog } from "@playkit/db/operations/logs"
import { db } from "@playkit/db"
import { tokens } from "@playkit/db/schema"
import { sql, eq, and, like } from "@playkit/db/orm"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function POST(request: NextRequest) {
  try {
    const user = await currentUser()
    if (!user) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const { gameId } = await request.json()

    if (!gameId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.MISSING_PARAMS), code: ERROR_CODES.MISSING_PARAMS }, { status: 400 })
    }

    // 验证游戏是否存在
    const game = await getGame(gameId)
    if (!game) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND), code: ERROR_CODES.GAME_NOT_FOUND }, { status: 404 })
    }

    // 检查用户是否已经有该游戏的player token
    const existingTokens = await db
      .select()
      .from(tokens)
      .where(
        and(
          eq(tokens.game_id, gameId),
          eq(tokens.user_uuid, user.id),
          like(tokens.id, 'player-%'),
          eq(tokens.is_active, true)
        )
      )

    if (existingTokens.length > 0) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.TOKEN_ALREADY_EXISTS), code: ERROR_CODES.TOKEN_ALREADY_EXISTS }, { status: 400 })
    }

    // 创建player token
    const token = await createPlayerToken(gameId, user.id)

    // 记录日志
    await createLog({
      userId: user.id,
      gameId,
      action: "create_player_token",
      details: {
        token_id: token.id,
        game_name: game.name,
      },
    })

    return NextResponse.json({
      token: token.id,
      gameId: token.game_id,
      createdAt: token.created_at,
    })
  } catch (error) {
    console.error("[SERVER] Failed to create player token:", error)
    await captureApiError(error, "/api/player/tokens/request", "POST")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_CREATE_TOKEN), code: ERROR_CODES.FAILED_TO_CREATE_TOKEN }, { status: 500 })
  }
}
