// 统一的Token认证中间件
import { type NextRequest, NextResponse } from "next/server"
import { verifyToken } from "@clerk/backend"
import { getTokenById } from "@playkit/db"
import { tokenAllows, SCOPES } from "@playkit/auth/scopes"

export interface AuthResult {
  success: boolean
  userId?: string
  token?: any
  error?: string
  errorCode?: string
}

/**
 * 验证Bearer Token (支持JWT和Player Token)
 */
export async function verifyBearerToken(request: NextRequest): Promise<AuthResult> {
  try {
    const authHeader = request.headers.get("authorization")
    
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return {
        success: false,
        error: "Authorization header required",
        errorCode: "AUTH_MISSING_HEADER"
      }
    }

    const token = authHeader.substring(7) // Remove 'Bearer ' prefix

    // 先尝试作为Player Token验证
    try {
      const playerToken = await getTokenById(token)
      if (playerToken) {
        return {
          success: true,
          userId: playerToken.user_uuid,
          token: playerToken
        }
      }
    } catch (error) {
      // Player token验证失败，继续尝试JWT
      console.log("Player token verification failed, trying JWT:", error)
    }

    // 尝试作为JWT验证
    try {
      const payload = await verifyToken(token, {
        secretKey: process.env.CLERK_SECRET_KEY!,
      })
      
      return {
        success: true,
        userId: payload.sub,
        token: { type: 'jwt', payload }
      }
    } catch (error) {
      console.log("JWT verification failed:", error)
    }

    return {
      success: false,
      error: "Invalid token",
      errorCode: "AUTH_INVALID_TOKEN"
    }

  } catch (error) {
    console.error("Token verification error:", error)
    return {
      success: false,
      error: "Authentication failed",
      errorCode: "AUTH_ERROR"
    }
  }
}

/**
 * 验证Player Token (仅限Player Token)
 */
export async function verifyPlayerToken(request: NextRequest): Promise<AuthResult> {
  try {
    const authHeader = request.headers.get("authorization")
    
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return {
        success: false,
        error: "Authorization header required",
        errorCode: "AUTH_MISSING_HEADER"
      }
    }

    const tokenId = authHeader.substring(7)
    const token = await getTokenById(tokenId)
    
    if (!token) {
      return {
        success: false,
        error: "Invalid player token", 
        errorCode: "AUTH_INVALID_TOKEN"
      }
    }

    if (!tokenAllows(token, SCOPES.PLAYER_PROFILE_READ)) {
      return {
        success: false,
        error: "Only player tokens are allowed",
        errorCode: "AUTH_WRONG_TOKEN_TYPE"
      }
    }

    return {
      success: true,
      userId: token.user_uuid,
      token: token
    }

  } catch (error) {
    console.error("Player token verification error:", error)
    return {
      success: false,
      error: "Authentication failed",
      errorCode: "AUTH_ERROR"
    }
  }
}

/**
 * 验证游戏访问权限
 */
export function verifyGameAccess(token: any, gameId: string): { allowed: boolean; error?: string } {
  // 如果是游戏特定token，必须匹配gameId
  if (token.game_id !== null && token.game_id !== gameId) {
    return {
      allowed: false,
      error: "Token is not authorized for this game"
    }
  }

  // 通用token (game_id = null) 可以访问任何游戏
  return { allowed: true }
}

/**
 * 创建统一的错误响应
 */
export function createAuthErrorResponse(authResult: AuthResult, status: number = 401): NextResponse {
  return NextResponse.json(
    {
      error: {
        code: authResult.errorCode || "AUTH_ERROR",
        message: authResult.error || "Authentication failed"
      }
    },
    { status }
  )
}