/**
 * POST /api/oauth/token
 *
 * RFC 8628 Section 3.4 - Device Access Token Request
 * Also supports refresh_token grant type (RFC 6749 Section 6).
 *
 * Unified token endpoint supporting:
 * - grant_type=urn:ietf:params:oauth:grant-type:device_code (device authorization)
 * - grant_type=refresh_token (token refresh)
 *
 * For device_code grant:
 *   - device_code: string (session_id)
 *   - code_verifier: string (PKCE)
 *
 * For refresh_token grant:
 *   - refresh_token: string
 */

import { NextRequest } from "next/server"
import {
  getDeviceAuthSession,
  updatePollTime,
  consumeSession,
} from "@/lib/device-auth/session"
import { verifyCodeChallenge } from "@/lib/oauth/pkce"
import { getTokenById, getTokenOwnerId } from "@playkit/db/operations/tokens"
import { getRefreshToken, getRefreshTokenByAccessToken, createRefreshToken, updateRefreshTokenAccessToken, revokeRefreshToken } from "@playkit/db/operations/refresh-tokens"
import { TOKEN_CONFIG } from "@playkit/db/operations/token-config"
import { getAccessTokenExpiresSec, getRefreshTokenExpiresSec } from "@playkit/db/operations/token-config"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { captureAuthError } from "@playkit/common/sentry"
import {
  createGlobalDeveloperToken,
  createGlobalPlayerToken,
  createPlayerToken,
  createDeveloperTokenWithExpiry,
} from "@playkit/db/operations/tokens"
import { getTokenTypeForScope, SCOPES, type TokenScope } from "@/lib/auth/scope"
import { logDeprecatedChannelUsage } from "@playkit/db/operations/token-channels"
import { db } from "@playkit/db"
import { tokens } from "@playkit/db/schema"
import { eq } from "@playkit/db/orm"

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true)
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { grant_type } = body

    if (grant_type === 'urn:ietf:params:oauth:grant-type:device_code') {
      return handleDeviceCodeGrant(body, request)
    }

    if (grant_type === 'refresh_token') {
      return handleRefreshTokenGrant(body, request)
    }

    // Legacy support: no grant_type but has refresh_token
    if (!grant_type && body.refresh_token) {
      return handleRefreshTokenGrant(body, request)
    }

    // Legacy support: no grant_type but has session_id + code_verifier (old poll format)
    if (!grant_type && body.session_id && body.code_verifier) {
      return handleDeviceCodeGrant({
        ...body,
        device_code: body.session_id,
      }, request)
    }

    return createCorsResponse(
      { error: 'unsupported_grant_type', error_description: 'Supported: urn:ietf:params:oauth:grant-type:device_code, refresh_token' },
      { status: 400 }, request, true
    )
  } catch (error) {
    console.error('[oauth/token] Error:', error)
    await captureAuthError(error, "oauth_token")
    return createCorsResponse(
      { error: 'server_error', error_description: 'Internal server error' },
      { status: 500 }, request, true
    )
  }
}

/**
 * Handle device_code grant type (RFC 8628 Section 3.4)
 */
async function handleDeviceCodeGrant(body: any, request: NextRequest) {
  const { device_code, code_verifier } = body

  if (!device_code) {
    return createCorsResponse(
      { error: 'invalid_request', error_description: 'device_code is required' },
      { status: 400 }, request, true
    )
  }

  if (!code_verifier) {
    return createCorsResponse(
      { error: 'invalid_request', error_description: 'code_verifier is required' },
      { status: 400 }, request, true
    )
  }

  const session = await getDeviceAuthSession(device_code)
  if (!session) {
    return createCorsResponse(
      { error: 'invalid_grant', error_description: 'Session not found' },
      { status: 400 }, request, true
    )
  }

  // Verify PKCE
  const isValidPKCE = await verifyCodeChallenge(code_verifier, session.code_challenge)
  if (!isValidPKCE) {
    return createCorsResponse(
      { error: 'invalid_grant', error_description: 'Invalid code_verifier' },
      { status: 400 }, request, true
    )
  }

  switch (session.status) {
    case 'pending': {
      if (new Date(session.expires_at) <= new Date()) {
        return createCorsResponse(
          { error: 'expired_token', error_description: 'The device code has expired' },
          { status: 400 }, request, true
        )
      }

      const pollResult = await updatePollTime(device_code)
      if (!pollResult.ok) {
        return createCorsResponse(
          { error: 'slow_down', error_description: 'Polling too frequently' },
          { status: 400 }, request, true
        )
      }

      return createCorsResponse(
        { error: 'authorization_pending', error_description: 'The authorization request is still pending' },
        { status: 400 }, request, true
      )
    }

    case 'authorized': {
      if (!session.token_id) {
        return createCorsResponse(
          { error: 'server_error', error_description: 'Token not found' },
          { status: 500 }, request, true
        )
      }

      const token = await getTokenById(session.token_id)
      if (!token) {
        return createCorsResponse(
          { error: 'server_error', error_description: 'Token not found' },
          { status: 500 }, request, true
        )
      }

      let refreshToken = await getRefreshTokenByAccessToken(token.id)
      if (!refreshToken) {
        refreshToken = await createRefreshToken(token.id, session.user_uuid!, session.game_id, 'device_auth')
      }

      await consumeSession(device_code)

      const expiresIn = token.expires_at
        ? Math.floor((new Date(token.expires_at).getTime() - Date.now()) / 1000)
        : TOKEN_CONFIG.ACCESS_TOKEN_EXPIRES_DAYS * 24 * 60 * 60

      const refreshExpiresIn = refreshToken.expires_at
        ? Math.floor((new Date(refreshToken.expires_at).getTime() - Date.now()) / 1000)
        : TOKEN_CONFIG.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60

      return createCorsResponse({
        access_token: token.id,
        token_type: 'Bearer',
        expires_in: expiresIn,
        refresh_token: refreshToken.id,
        refresh_expires_in: refreshExpiresIn,
        scope: token.scopes?.length ? token.scopes.join(" ") : session.scope,
      }, {}, request, true)
    }

    case 'denied':
      return createCorsResponse(
        { error: 'access_denied', error_description: 'The user denied the authorization request' },
        { status: 400 }, request, true
      )

    case 'expired':
      return createCorsResponse(
        { error: 'expired_token', error_description: 'The device code has expired' },
        { status: 400 }, request, true
      )

    case 'consumed':
      return createCorsResponse(
        { error: 'invalid_grant', error_description: 'The device code has already been used' },
        { status: 400 }, request, true
      )

    default:
      return createCorsResponse(
        { error: 'server_error', error_description: 'Unknown session status' },
        { status: 500 }, request, true
      )
  }
}

/**
 * Handle refresh_token grant type (RFC 6749 Section 6)
 * Includes refresh token rotation for security.
 */
async function handleRefreshTokenGrant(body: any, request: NextRequest) {
  const { refresh_token } = body

  if (!refresh_token) {
    return createCorsResponse(
      { error: 'invalid_request', error_description: 'refresh_token is required' },
      { status: 400 }, request, true
    )
  }

  const rt = await getRefreshToken(refresh_token)
  if (!rt) {
    return createCorsResponse(
      { error: 'invalid_grant', error_description: 'Invalid or expired refresh token' },
      { status: 401 }, request, true
    )
  }

  // Get old token to preserve scope set
  const oldToken = await getTokenById(rt.access_token_id)
  const oldScopes = oldToken?.scopes && oldToken.scopes.length > 0
    ? oldToken.scopes
    : [SCOPES.PLAYER_PLAY]
  const tokenOwnerId = oldToken ? getTokenOwnerId(oldToken) : rt.user_uuid
  const remainingBalance = oldToken?.available_balance_usd == null
    ? undefined
    : Number(oldToken.available_balance_usd)
  // The OAuth init contract still surfaces a single bundle alias; the
  // tokenType lookup needs that single value. resolveScopes accepts mixed
  // sets so this only affects the legacy-shaped fields in the response.
  const primaryScope = oldScopes[0] as TokenScope

  // Revoke old access token
  await db.update(tokens).set({ is_active: false }).where(eq(tokens.id, rt.access_token_id))

  // Create new access token
  let newAccessToken
  const tokenType = getTokenTypeForScope(primaryScope)

  if (rt.game_id) {
    if (tokenType === 'developer') {
      newAccessToken = await createDeveloperTokenWithExpiry(rt.game_id, rt.user_uuid, rt.channel, oldScopes, tokenOwnerId, remainingBalance)
    } else {
      newAccessToken = await createPlayerToken(rt.game_id, rt.user_uuid, rt.channel, oldScopes)
    }
  } else {
    logDeprecatedChannelUsage(rt.channel, `token refresh for user ${rt.user_uuid}`)
    if (tokenType === 'developer') {
      newAccessToken = await createGlobalDeveloperToken(rt.user_uuid, rt.channel, oldScopes, tokenOwnerId, remainingBalance)
    } else {
      newAccessToken = await createGlobalPlayerToken(rt.user_uuid, rt.channel, undefined, oldScopes, remainingBalance)
    }
  }

  // Refresh token rotation: revoke old, create new
  await revokeRefreshToken(refresh_token)
  const newRefreshToken = await createRefreshToken(newAccessToken.id, rt.user_uuid, rt.game_id, rt.channel)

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
  }, {}, request, true)
}
