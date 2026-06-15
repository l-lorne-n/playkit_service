import { type NextRequest, NextResponse } from "next/server"
import { verifyToken } from "@clerk/backend"
import { db } from "@playkit/db"
import { users, tokens, games } from "@playkit/db/schema"
import { eq, and, desc, gt, isNull, or, like } from "@playkit/db/orm"
import { createPlayerToken } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { toISO8601 } from "@/lib/api-date-utils"

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization")

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.AUTHORIZATION_HEADER_REQUIRED), code: ERROR_CODES.AUTHORIZATION_HEADER_REQUIRED }, { status: 401 })
    }

    const token = authHeader.substring(7) // Remove 'Bearer ' prefix
    const { searchParams } = new URL(request.url)
    const gameId = searchParams.get("gameId")

    if (!gameId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.GAME_ID_REQUIRED), code: ERROR_CODES.GAME_ID_REQUIRED }, { status: 400 })
    }

    // Verify the JWT token with Clerk
    const payload = await verifyToken(token, {
      secretKey: process.env.CLERK_SECRET_KEY!,
    })

    const userId = payload.sub

    // Note: The users table uses clerk_user_id as primary key, which is the userId from Clerk
    // So we can use userId directly for queries

    // Get valid (non-expired) player token for the specific game
    const tokenResult = await db
      .select({
        token: tokens.id,
        name: tokens.name,
        created_at: tokens.created_at,
        last_used_at: tokens.last_used_at,
        expires_at: tokens.expires_at,
      })
      .from(tokens)
      .innerJoin(games, eq(tokens.game_id, games.id))
      .where(
        and(
          eq(tokens.user_uuid, userId),
          eq(games.id, gameId),
          eq(tokens.is_active, true),
          like(tokens.id, 'player-%'),
          or(
            isNull(tokens.expires_at),
            gt(tokens.expires_at, new Date().toISOString())
          )
        )
      )
      .orderBy(desc(tokens.created_at))
      .limit(1)

    let playerToken = tokenResult[0]

    // If no valid token exists, create a new one
    if (!playerToken) {
      console.log(`[API] No valid player token found for user ${userId} and game ${gameId}, creating new token`)

      try {
        // Create new player token with 7-day expiration
        const newToken = await createPlayerToken(gameId, userId)

        // Fetch the newly created token details
        const newTokenResult = await db
          .select({
            token: tokens.id,
            name: tokens.name,
            created_at: tokens.created_at,
            last_used_at: tokens.last_used_at,
            expires_at: tokens.expires_at,
          })
          .from(tokens)
          .where(eq(tokens.id, newToken.id))
          .limit(1)

        playerToken = newTokenResult[0]

        console.log(`[API] Created new player token for user ${userId} and game ${gameId}`)
      } catch (error) {
        console.error(`[API] Failed to create player token:`, error)
        await captureApiError(error, "/api/external/player-token", "GET")
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_CREATE_TOKEN), code: ERROR_CODES.FAILED_TO_CREATE_TOKEN }, { status: 500 })
      }
    }

    return NextResponse.json({
      userId: userId,
      gameId: gameId,
      token: playerToken.token,
      name: playerToken.name,
      createdAt: toISO8601(playerToken.created_at),
      lastUsedAt: toISO8601(playerToken.last_used_at),
      expiresAt: toISO8601(playerToken.expires_at),
    })
  } catch (error) {
    console.error("Error fetching player token:", error)
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_TOKEN_OR_SERVER_ERROR), code: ERROR_CODES.INVALID_TOKEN_OR_SERVER_ERROR }, { status: 401 })
  }
}
