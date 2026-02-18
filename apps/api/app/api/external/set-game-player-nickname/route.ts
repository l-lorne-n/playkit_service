import { type NextRequest } from "next/server"
import { verifyBearerToken, createAuthErrorResponse } from "@/lib/auth/token-middleware"
import { setGamePlayerNickname, validateNickname } from "@/lib/database"
import { createCorsResponse, handleCorsOptions, addCorsHeaders } from "@/lib/cors"
import { moderateText } from "@/lib/moderation"
import { ERROR_CODES } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// Handle preflight OPTIONS request
export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

export async function POST(request: NextRequest) {
  try {
    // 使用统一的认证中间件 (支持JWT和Player Token)
    const authResult = await verifyBearerToken(request)

    if (!authResult.success) {
      const errorResponse = createAuthErrorResponse(authResult)
      return addCorsHeaders(errorResponse, request)
    }

    const userId = authResult.userId!
    const token = authResult.token

    // 必须是绑定到特定游戏的player token
    if (!token || token.type === 'jwt') {
      return createCorsResponse({
        error: {
          code: "INVALID_TOKEN_TYPE",
          message: "This endpoint requires a game-specific player token"
        }
      }, { status: 400 }, request)
    }

    // 检查token是否绑定到特定游戏
    if (!token.game_id) {
      return createCorsResponse({
        error: {
          code: "GLOBAL_TOKEN_NOT_ALLOWED",
          message: "This endpoint requires a game-specific player token, not a global player token"
        }
      }, { status: 400 }, request)
    }

    const gameId = token.game_id

    // 解析请求体
    let body: { nickname?: string }
    try {
      body = await request.json()
    } catch {
      return createCorsResponse({
        error: {
          code: "INVALID_REQUEST_BODY",
          message: "Invalid JSON body"
        }
      }, { status: 400 }, request)
    }

    const { nickname } = body

    if (!nickname) {
      return createCorsResponse({
        error: {
          code: "NICKNAME_REQUIRED",
          message: "Nickname is required"
        }
      }, { status: 400 }, request)
    }

    // 验证昵称格式
    const validation = validateNickname(nickname)
    if (!validation.valid) {
      return createCorsResponse({
        error: {
          code: "INVALID_NICKNAME",
          message: validation.error
        }
      }, { status: 400 }, request)
    }

    // 内容审核
    try {
      const moderationResult = await moderateText(nickname.trim())
      if (moderationResult.results[0]?.flagged) {
        return createCorsResponse({
          error: {
            code: ERROR_CODES.MODERATION_FLAGGED,
            message: "Nickname contains inappropriate content"
          }
        }, { status: 400 }, request)
      }
    } catch (moderationError) {
      // 审核服务出错时记录日志但不阻止操作
      console.error("Moderation service error:", moderationError)
    }

    // 保存昵称
    const result = await setGamePlayerNickname(gameId, userId, nickname)

    return createCorsResponse({
      success: true,
      nickname: result.nickname,
      gameId: gameId
    }, {}, request)

  } catch (error) {
    console.error("Error setting player nickname:", error)
    await captureApiError(error, "/api/external/set-game-player-nickname", "POST")
    return createCorsResponse({
      error: {
        code: "SERVER_ERROR",
        message: "Server error"
      }
    }, { status: 500 }, request)
  }
}
