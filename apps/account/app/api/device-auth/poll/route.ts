/**
 * GET /api/device-auth/poll
 *
 * Legacy compatibility route used by JS SDK and Unity SDK.
 * Converts GET with query params to POST /api/oauth/token (RFC 8628).
 *
 * Query params: session_id, code_verifier
 * Response: { status, access_token?, refresh_token?, ... } or { error }
 */

import { NextRequest } from "next/server"
import {
  getDeviceAuthSession,
  updatePollTime,
  consumeSession,
} from "@/lib/device-auth/session"
import { verifyCodeChallenge } from "@/lib/oauth/pkce"
import { getTokenById } from "@playkit/db/operations/tokens"
import { getRefreshTokenByAccessToken, createRefreshToken } from "@playkit/db/operations/refresh-tokens"
import { TOKEN_CONFIG } from "@playkit/db/operations/token-config"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { captureAuthError } from "@playkit/common/sentry"

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true)
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const sessionId = searchParams.get('session_id')
    const codeVerifier = searchParams.get('code_verifier')

    if (!sessionId) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'session_id is required' },
        { status: 400 }, request, true
      )
    }

    if (!codeVerifier) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'code_verifier is required' },
        { status: 400 }, request, true
      )
    }

    const session = await getDeviceAuthSession(sessionId)
    if (!session) {
      return createCorsResponse(
        { error: 'invalid_grant', error_description: 'Session not found' },
        { status: 400 }, request, true
      )
    }

    // Verify PKCE
    const isValidPKCE = await verifyCodeChallenge(codeVerifier, session.code_challenge)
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
            { status: 'expired', error: 'expired_token' },
            { status: 200 }, request, true
          )
        }

        const pollResult = await updatePollTime(sessionId)
        if (!pollResult.ok) {
          return createCorsResponse(
            { status: 'pending', error: 'slow_down' },
            { status: 200 }, request, true
          )
        }

        return createCorsResponse(
          { status: 'pending' },
          { status: 200 }, request, true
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

        await consumeSession(sessionId)

        const expiresIn = token.expires_at
          ? Math.floor((new Date(token.expires_at).getTime() - Date.now()) / 1000)
          : TOKEN_CONFIG.ACCESS_TOKEN_EXPIRES_DAYS * 24 * 60 * 60

        const refreshExpiresIn = refreshToken.expires_at
          ? Math.floor((new Date(refreshToken.expires_at).getTime() - Date.now()) / 1000)
          : TOKEN_CONFIG.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60

        return createCorsResponse({
          status: 'authorized',
          access_token: token.id,
          token_type: 'Bearer',
          expires_in: expiresIn,
          refresh_token: refreshToken.id,
          refresh_expires_in: refreshExpiresIn,
          // OAuth response shape is a space-separated scope string. Tokens
          // now hold a scope array (text[]); if it's a single bundle alias
          // like 'developer:full' that round-trips byte-for-byte. Falls back
          // to the session-requested scope when the token row is empty.
          scope: token.scopes?.length ? token.scopes.join(" ") : session.scope,
        }, { status: 200 }, request, true)
      }

      case 'denied':
        return createCorsResponse(
          { status: 'denied', error: 'access_denied' },
          { status: 200 }, request, true
        )

      case 'expired':
        return createCorsResponse(
          { status: 'expired', error: 'expired_token' },
          { status: 200 }, request, true
        )

      case 'consumed':
        return createCorsResponse(
          { status: 'expired', error: 'invalid_grant', error_description: 'Session already consumed' },
          { status: 200 }, request, true
        )

      default:
        return createCorsResponse(
          { error: 'server_error', error_description: 'Unknown session status' },
          { status: 500 }, request, true
        )
    }
  } catch (error) {
    console.error('[device-auth/poll] Error:', error)
    await captureAuthError(error, "legacy_device_auth_poll")
    return createCorsResponse(
      { error: 'server_error', error_description: 'Internal server error' },
      { status: 500 }, request, true
    )
  }
}
