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

// ============================================================================
// Auth Cache: L1 Memory (120s) → L2 Redis (5min) → L3 DB
// Same layered pattern as routing-table.ts.
// On warm instance within TTL: 0ms. On L1 miss: ~5ms Redis. On L2 miss: ~200ms DB.
// ============================================================================

import { getRedis } from "@playkit/common/redis"

const L1_AUTH_TTL_MS = 120_000    // Memory: 2 minutes
const L2_AUTH_TTL_S = 300         // Redis: 5 minutes
const AUTH_CACHE_MAX_ENTRIES = 500

interface CacheEntry<T> { data: T | null; expiresAt: number }

const tokenCache = new Map<string, CacheEntry<Token>>()
const gameCache = new Map<string, CacheEntry<Game>>()

function evictIfFull<T>(cache: Map<string, CacheEntry<T>>): void {
  if (cache.size >= AUTH_CACHE_MAX_ENTRIES) {
    const entries = Array.from(cache.keys())
    const toEvict = Math.floor(entries.length * 0.25)
    for (let i = 0; i < toEvict; i++) {
      cache.delete(entries[i])
    }
  }
}

async function getCachedToken(tokenId: string): Promise<Token | null> {
  // L1: Memory
  const cached = tokenCache.get(tokenId)
  if (cached && Date.now() < cached.expiresAt) {
    console.log(`[AUTH-CACHE] Token L1 hit: ${tokenId.substring(0, 12)}...`)
    return cached.data
  }

  // L2: Redis
  try {
    const redisStart = Date.now()
    const redis = getRedis()
    const redisData = await redis.get(`auth:token:${tokenId}`)
    if (redisData) {
      console.log(`[AUTH-CACHE] Token L2 Redis hit (${Date.now() - redisStart}ms): ${tokenId.substring(0, 12)}...`)
      const token = JSON.parse(redisData) as Token | null
      evictIfFull(tokenCache)
      tokenCache.set(tokenId, { data: token, expiresAt: Date.now() + L1_AUTH_TTL_MS })
      return token
    }
    console.log(`[AUTH-CACHE] Token L2 Redis miss (${Date.now() - redisStart}ms)`)
  } catch (err) {
    console.error("[AUTH-CACHE] Token L2 Redis read failed:", err)
  }

  // L3: DB
  const dbStart = Date.now()
  console.log(`[AUTH-CACHE] Token querying DB...`)
  const token = await getTokenById(tokenId)
  console.log(`[AUTH-CACHE] Token DB query completed (${Date.now() - dbStart}ms): found=${!!token}`)

  // Backfill L1 + L2
  evictIfFull(tokenCache)
  tokenCache.set(tokenId, { data: token, expiresAt: Date.now() + L1_AUTH_TTL_MS })
  try {
    const redis = getRedis()
    redis.set(`auth:token:${tokenId}`, JSON.stringify(token), "EX", L2_AUTH_TTL_S).catch(() => {})
  } catch {}

  return token
}

async function getCachedGame(gameId: string): Promise<Game | null> {
  // L1: Memory
  const cached = gameCache.get(gameId)
  if (cached && Date.now() < cached.expiresAt) {
    console.log(`[AUTH-CACHE] Game L1 hit: ${gameId.substring(0, 12)}...`)
    return cached.data
  }

  // L2: Redis
  try {
    const redisStart = Date.now()
    const redis = getRedis()
    const redisData = await redis.get(`auth:game:${gameId}`)
    if (redisData) {
      console.log(`[AUTH-CACHE] Game L2 Redis hit (${Date.now() - redisStart}ms): ${gameId.substring(0, 12)}...`)
      const game = JSON.parse(redisData) as Game | null
      evictIfFull(gameCache)
      gameCache.set(gameId, { data: game, expiresAt: Date.now() + L1_AUTH_TTL_MS })
      return game
    }
    console.log(`[AUTH-CACHE] Game L2 Redis miss (${Date.now() - redisStart}ms)`)
  } catch (err) {
    console.error("[AUTH-CACHE] Game L2 Redis read failed:", err)
  }

  // L3: DB
  const dbStart = Date.now()
  console.log(`[AUTH-CACHE] Game querying DB...`)
  const game = await getGame(gameId)
  console.log(`[AUTH-CACHE] Game DB query completed (${Date.now() - dbStart}ms): found=${!!game}`)

  // Backfill L1 + L2
  evictIfFull(gameCache)
  gameCache.set(gameId, { data: game, expiresAt: Date.now() + L1_AUTH_TTL_MS })
  try {
    const redis = getRedis()
    redis.set(`auth:game:${gameId}`, JSON.stringify(game), "EX", L2_AUTH_TTL_S).catch(() => {})
  } catch {}

  return game
}

/** Invalidate a token from L1 + L2 cache */
export function invalidateTokenCache(tokenId: string): void {
  tokenCache.delete(tokenId)
  try { getRedis().del(`auth:token:${tokenId}`).catch(() => {}) } catch {}
}

/** Invalidate a game from L1 + L2 cache */
export function invalidateGameCache(gameId: string): void {
  gameCache.delete(gameId)
  try { getRedis().del(`auth:game:${gameId}`).catch(() => {}) } catch {}
}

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

  // 3. Fetch token and game in parallel (with L1 memory cache, 30s TTL)
  const authStart = Date.now()
  console.log("[AUTH] Fetching token + game (parallel, cached)...")
  const [token, game] = await Promise.all([
    getCachedToken(tokenId),
    getCachedGame(gameId),
  ])
  console.log(`[AUTH] Token + game fetch completed (${Date.now() - authStart}ms): token=${!!token}, game=${!!game}`)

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

  // 2. Validate token exists (with L1 memory cache)
  const token = await getCachedToken(tokenId)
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
