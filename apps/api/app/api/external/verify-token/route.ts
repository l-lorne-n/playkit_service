import { type NextRequest, NextResponse } from "next/server"
import { verifyBearerToken, createAuthErrorResponse } from "@/lib/auth/token-middleware"
import { handleCorsOptions, addCorsHeaders } from "@/lib/cors"

/**
 * Lightweight token verification endpoint
 *
 * This endpoint only validates the token without triggering side effects
 * like daily credits refresh or bonus grants. Use this for high-frequency
 * token validation in backend services.
 *
 * For full player info with balance and bonuses, use /api/external/player-info
 */

// Handle preflight OPTIONS request
export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

export async function GET(request: NextRequest) {
  try {
    // Use unified auth middleware (supports JWT and Player Token)
    const authResult = await verifyBearerToken(request)

    if (!authResult.success) {
      const errorResponse = createAuthErrorResponse(authResult)
      return addCorsHeaders(errorResponse, request)
    }

    const userId = authResult.userId!
    const token = authResult.token

    // Determine token type
    let tokenType: 'player' | 'developer' | 'jwt' = 'jwt'
    if (token?.token_type === 'developer') {
      tokenType = 'developer'
    } else if (token?.token_type === 'player') {
      tokenType = 'player'
    }

    // Build minimal response
    const response = {
      valid: true,
      userId: userId,
      tokenType: tokenType,
      gameId: token?.game_id || null,
      expiresAt: token?.expires_at || null,
    }

    return addCorsHeaders(
      NextResponse.json(response),
      request
    )
  } catch (error) {
    console.error("Error verifying token:", error)
    return addCorsHeaders(
      NextResponse.json(
        {
          valid: false,
          error: {
            code: "AUTH_ERROR",
            message: "Token verification failed"
          }
        },
        { status: 500 }
      ),
      request
    )
  }
}
