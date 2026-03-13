/**
 * AI Endpoint Authentication Middleware
 *
 * Handles all authentication and authorization logic for AI endpoints:
 * - GameId validation
 * - Bearer token extraction and validation
 * - Game existence and suspension checks
 * - Token-game association validation
 * - Billing info calculation
 */

import { NextRequest, NextResponse } from "next/server"
import { getTokenById, updateTokenLastUsed } from "@playkit/db/operations/tokens"
import { getGame } from "@playkit/db/operations/games"
import { getBillingInfo, logImmediately } from "@/lib/log-utils"
import { isValidUUID, looksLikeDeveloperToken } from "@/lib/utils/uuid-validator"
import { ERROR_CODES } from "@playkit/common/errors"
import { AIErrors } from "@/lib/ai/response/error-response"
import type { Token, Game } from "@playkit/db/types"

export interface AuthSuccessResult {
  success: true
  token: Token
  game: Game
  billingInfo: {
    billedTo: string
    billingMode: "player" | "developer"
  }
}

export interface AuthFailureResult {
  success: false
  response: NextResponse
}

export type AuthResult = AuthSuccessResult | AuthFailureResult

/**
 * Authenticate and authorize an AI endpoint request
 *
 * This function performs the following checks in order:
 * 1. Validate gameId format (UUID)
 * 2. Extract and validate Bearer token
 * 3. Verify game exists
 * 4. Check token-game association
 * 5. Check game suspension status
 * 6. Update token last used timestamp
 *
 * @param request - The incoming Next.js request
 * @param gameId - The game ID from the route params
 * @returns AuthResult with either success data or error response
 */
export async function authenticateRequest(
  request: NextRequest,
  gameId: string
): Promise<AuthResult> {
  // 1. Validate gameId format
  if (!isValidUUID(gameId)) {
    const isDeveloperToken = looksLikeDeveloperToken(gameId)
    console.error("[AUTH] Invalid game ID:", gameId)

    return {
      success: false,
      response: isDeveloperToken
        ? AIErrors.invalidGameIdDevToken()
        : AIErrors.invalidGameId(gameId),
    }
  }

  // 2. Extract Bearer token from Authorization header
  const authHeader = request.headers.get("authorization")
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    console.error("[AUTH] Missing or invalid Authorization header")
    return {
      success: false,
      response: AIErrors.authMissing(),
    }
  }

  const tokenId = authHeader.substring(7)

  // 3. Fetch token and game in parallel (optimization: reduces latency by ~10ms)
  const [token, game] = await Promise.all([
    getTokenById(tokenId),
    getGame(gameId),
  ])

  // 4. Validate token
  if (!token) {
    console.error("[AUTH] Invalid token")
    return {
      success: false,
      response: AIErrors.authInvalid(),
    }
  }

  // 5. Verify game exists
  if (!game) {
    console.error("[AUTH] Game not found:", gameId)
    const traceId = await logImmediately({
      userId: token.user_uuid,
      gameId,
      action: "ai_error",
      details: {
        error: {
          code: ERROR_CODES.GAME_NOT_FOUND,
          message: "Game not found",
        },
      },
    })
    return {
      success: false,
      response: AIErrors.gameNotFound(traceId || undefined),
    }
  }

  // 6. Validate token-game association
  // Token must either be:
  // - A global token (game_id = null)
  // - Associated with this specific game
  if (token.game_id !== null && token.game_id !== gameId) {
    console.error("[AUTH] Token-game mismatch")
    const traceId = await logImmediately({
      userId: token.user_uuid,
      gameId,
      action: "ai_error",
      details: {
        error: {
          code: ERROR_CODES.AUTH_TOKEN_GAME_MISMATCH,
          message: "Token does not match game",
        },
      },
    })
    return {
      success: false,
      response: AIErrors.authTokenGameMismatch(),
    }
  }

  // 7. Check if game is suspended
  if (game.is_suspended) {
    console.error("[AUTH] Game is suspended:", gameId)
    return {
      success: false,
      response: AIErrors.gameSuspended(),
    }
  }

  // 7.5 Block player tokens from AI endpoints if game has this restriction
  if (game.block_player_ai_access && token.token_type === "player") {
    console.error("[AUTH] Player token blocked from AI access for game:", gameId)
    return {
      success: false,
      response: AIErrors.playerAiAccessBlocked(),
    }
  }

  // 8. Update token last used timestamp (fire and forget)
  updateTokenLastUsed(token.id).catch((err) => {
    console.error("[AUTH] Failed to update token last used:", err)
  })

  // 9. Calculate billing info
  const billingInfo = getBillingInfo(game, token.user_uuid)

  return {
    success: true,
    token,
    game,
    billingInfo,
  }
}

/**
 * Helper to extract Bearer token from request
 * Returns null if no valid Bearer token is found
 */
export function extractBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization")
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null
  }
  return authHeader.substring(7)
}

// ============================================
// Token-only authentication (no gameId)
// ============================================

import { createOpenAIError } from "@/lib/ai/response/openai-format"

export interface AuthWithoutGameSuccessResult {
  success: true
  token: Token
  billingInfo: {
    billedTo: string
    billingMode: "developer"
  }
}

export interface AuthWithoutGameFailureResult {
  success: false
  response: NextResponse
}

export type AuthWithoutGameResult = AuthWithoutGameSuccessResult | AuthWithoutGameFailureResult

/**
 * Authenticate an AI endpoint request using only the Bearer token.
 * No gameId required. Only developer tokens are accepted.
 */
export async function authenticateWithoutGame(
  request: NextRequest,
): Promise<AuthWithoutGameResult> {
  // 1. Extract Bearer token
  const tokenId = extractBearerToken(request)
  if (!tokenId) {
    console.error("[AUTH-DIRECT] Missing or invalid Authorization header")
    return {
      success: false,
      response: createOpenAIError(
        ERROR_CODES.AUTH_MISSING_HEADER,
        "Missing or invalid Authorization header. Use: Authorization: Bearer {your_token}",
        401,
      ),
    }
  }

  // 2. Validate token exists
  const token = await getTokenById(tokenId)
  if (!token) {
    console.error("[AUTH-DIRECT] Invalid token")
    return {
      success: false,
      response: createOpenAIError(
        ERROR_CODES.AUTH_INVALID_TOKEN,
        "Invalid API key provided.",
        401,
      ),
    }
  }

  // 3. Validate token is developer type
  if (token.token_type !== "developer") {
    console.error("[AUTH-DIRECT] Non-developer token used on direct API endpoint")
    return {
      success: false,
      response: createOpenAIError(
        ERROR_CODES.UNAUTHORIZED,
        "This endpoint requires a developer token. Player tokens are not supported for direct API access.",
        401,
      ),
    }
  }

  // 4. Update last_used_at (fire and forget)
  updateTokenLastUsed(token.id).catch((err) => {
    console.error("[AUTH-DIRECT] Failed to update token last used:", err)
  })

  return {
    success: true,
    token,
    billingInfo: {
      billedTo: token.user_uuid,
      billingMode: "developer",
    },
  }
}
