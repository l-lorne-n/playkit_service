import { type NextRequest } from "next/server"
import { createApiError } from "@playkit/common/errors"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { getRefreshToken, updateRefreshTokenAccessToken, createRefreshToken, revokeRefreshToken } from "@playkit/db/operations/refresh-tokens"
import {
  createDeveloperTokenWithExpiry,
  createGlobalDeveloperToken,
  createGlobalPlayerToken,
  createPlayerToken,
  getTokenById,
  getTokenOwnerId,
} from "@/lib/database"
import { getAccessTokenExpiresSec, getRefreshTokenExpiresSec } from "@playkit/db/operations/token-config"
import { db } from "@playkit/db"
import { tokens } from "@playkit/db/schema"
import { eq } from "@playkit/db/orm"
import { getTokenTypeForScope, SCOPES, type TokenScope } from "@/lib/auth/scope"
import { logDeprecatedChannelUsage } from "@playkit/db/operations/token-channels"
import { captureApiError } from "@playkit/common/sentry"

interface RefreshRequest {
  refresh_token: string
}

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

export async function POST(request: NextRequest) {
  try {
    console.log(`[AUTH] Received token refresh request`)
    const { refresh_token }: RefreshRequest = await request.json()

    // --- Parameter Validation ---
    if (!refresh_token) {
      return createCorsResponse(
        createApiError("MISSING_PARAMETERS", "refresh_token is required", 400),
        { status: 400 }
      )
    }

    // --- Get Refresh Token ---
    const rt = await getRefreshToken(refresh_token)
    if (!rt) {
      console.warn(`[AUTH] Invalid or expired refresh token: ${refresh_token}`)
      return createCorsResponse(
        createApiError("INVALID_REQUEST", "Invalid or expired refresh token", 401),
        { status: 401 }
      )
    }

    console.log(`[AUTH] Refresh token validated for user: ${rt.user_uuid}`)

    // --- Get old token to preserve scope set ---
    const oldToken = await getTokenById(rt.access_token_id)
    const oldScopes = oldToken?.scopes && oldToken.scopes.length > 0
      ? oldToken.scopes
      : [SCOPES.PLAYER_PLAY]
    const primaryScope = oldScopes[0] as TokenScope

    // --- Revoke old access token ---
    console.log(`[AUTH] Revoking old access token: ${rt.access_token_id}`)
    await db
      .update(tokens)
      .set({ is_active: false })
      .where(eq(tokens.id, rt.access_token_id))

    // --- Create new access token with preserved scope and remaining balance ---
    let newAccessToken
    const tokenType = getTokenTypeForScope(primaryScope)

    // Inherit remaining spending limit from old token (forward compatible: NULL = use default)
    const remainingBalance = oldToken?.available_balance_usd
      ? parseFloat(oldToken.available_balance_usd)
      : undefined
    const tokenOwnerId = oldToken ? getTokenOwnerId(oldToken) : rt.user_uuid

    if (rt.game_id) {
      // Game-bound token
      console.log(`[AUTH] Creating new game-bound access token for game: ${rt.game_id}, scopes: ${oldScopes.join(",")}, remainingBalance: ${remainingBalance}`)
      if (tokenType === 'developer') {
        newAccessToken = await createDeveloperTokenWithExpiry(rt.game_id, rt.user_uuid, rt.channel, oldScopes, tokenOwnerId, remainingBalance)
      } else {
        newAccessToken = await createPlayerToken(rt.game_id, rt.user_uuid, rt.channel, oldScopes, undefined, remainingBalance)
      }
    } else {
      logDeprecatedChannelUsage(rt.channel, `token refresh for user ${rt.user_uuid}`)
      console.log(`[AUTH] Creating new global access token with channel: ${rt.channel}, remainingBalance: ${remainingBalance}`)
      if (tokenType === "developer") {
        newAccessToken = await createGlobalDeveloperToken(
          rt.user_uuid,
          rt.channel,
          oldScopes,
          tokenOwnerId,
          remainingBalance,
        )
      } else {
        newAccessToken = await createGlobalPlayerToken(rt.user_uuid, rt.channel, undefined, undefined, remainingBalance)
      }
    }
    console.log(`[AUTH] New access token created: ${newAccessToken.id}`)

    // --- Refresh token rotation (security best practice) ---
    // Revoke old refresh token and issue a new one
    await revokeRefreshToken(refresh_token)
    const newRefreshToken = await createRefreshToken(newAccessToken.id, rt.user_uuid, rt.game_id, rt.channel)

    console.log(`[AUTH] Token refresh successful with rotation, scopes: ${newAccessToken.scopes.join(",")}`)

    return createCorsResponse({
      access_token: newAccessToken.id,
      token_type: "Bearer",
      expires_in: getAccessTokenExpiresSec(),
      refresh_token: newRefreshToken.id,
      refresh_expires_in: getRefreshTokenExpiresSec(),
      game_id: rt.game_id || null,
      scope: newAccessToken.scopes?.length
        ? newAccessToken.scopes.join(" ")
        : primaryScope,
    })

  } catch (error) {
    console.error('[AUTH] Token refresh error:', error)
    await captureApiError(error, "/api/auth/refresh", "POST")
    return createCorsResponse(
      createApiError("INTERNAL_ERROR", "Internal server error", 500),
      { status: 500 }
    )
  }
}
