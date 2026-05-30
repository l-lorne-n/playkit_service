import { type NextRequest, NextResponse } from "next/server"
import { currentUser } from "@clerk/nextjs/server"
import { db } from "@playkit/db"
import { tokens, games } from "@playkit/db/schema"
import { sql, eq, and, isNull, gt } from "@playkit/db/orm"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    const user = await currentUser()
    if (!user) {
      console.error("[SERVER] Unauthorized access to player tokens")
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    console.log("[SERVER] Getting player tokens for user:", user.id)

    // 获取用户的有效（未过期）player tokens
    const userTokens = await db
      .select({
        id: tokens.id,
        game_id: tokens.game_id,
        user_uuid: tokens.user_uuid,
        token_type: tokens.token_type,
        is_active: tokens.is_active,
        created_at: tokens.created_at,
        last_used_at: tokens.last_used_at,
        expires_at: tokens.expires_at,
        name: tokens.name,
        channel: tokens.channel,
        scopes: tokens.scopes,
        owner_id: tokens.owner_id,
        created_by: tokens.created_by,
        game_name: games.name,
      })
      .from(tokens)
      .leftJoin(games, eq(tokens.game_id, games.id))
      .where(
        and(
          eq(tokens.user_uuid, user.id),
          eq(tokens.token_type, 'player'),
          eq(tokens.is_active, true),
          sql`(${tokens.expires_at} IS NULL OR ${tokens.expires_at} > NOW())`
        )
      )
      .orderBy(sql`${tokens.created_at} DESC`)

    console.log("[SERVER] Found valid player tokens:", userTokens.length)
    console.log("[SERVER] Player tokens:", userTokens)

    return NextResponse.json({ tokens: userTokens })
  } catch (error) {
    console.error("[SERVER] Failed to get player tokens:", error)
    console.error("[SERVER] Error stack:", error instanceof Error ? error.stack : "No stack trace")
    await captureApiError(error, "/api/player/tokens", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_GET_TOKENS), code: ERROR_CODES.FAILED_TO_GET_TOKENS }, { status: 500 })
  }
}
