/**
 * POST /api/auth/device/token
 *
 * RFC 8628 Device Access Token Request (Unreal SDK compatible)
 *
 * Maps Unreal SDK's POST-based token polling to the internal device-auth/poll logic.
 * Request:  { client_id, device_code, grant_type, code_verifier }
 * Response: { access_token, refresh_token } or error responses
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

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      device_code: sessionId,
      code_verifier: codeVerifier,
    } = body

    // Validate required parameters
    if (!sessionId) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'device_code is required' },
        { status: 400 }, request, true
      )
    }

    if (!codeVerifier) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'code_verifier is required' },
        { status: 400 }, request, true
      )
    }

    // Get session
    const session = await getDeviceAuthSession(sessionId)
    if (!session) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'Session not found' },
        { status: 404 }, request, true
      )
    }

    // Verify PKCE code_verifier
    const isValidPKCE = await verifyCodeChallenge(codeVerifier, session.code_challenge)
    if (!isValidPKCE) {
      return createCorsResponse(
        { error: 'invalid_grant', error_description: 'Invalid code_verifier' },
        { status: 400 }, request, true
      )
    }

    // Check session status
    switch (session.status) {
      case 'pending': {
        // Check if expired
        if (new Date(session.expires_at) <= new Date()) {
          return createCorsResponse(
            { error: 'expired_token', error_description: 'Session has expired' },
            { status: 400 }, request, true
          )
        }

        // Check poll interval
        const pollResult = await updatePollTime(sessionId)
        if (!pollResult.ok) {
          return createCorsResponse(
            { error: 'slow_down', error_description: 'Polling too frequently' },
            { status: 400 }, request, true
          )
        }

        // Still waiting for authorization
        return createCorsResponse(
          { error: 'authorization_pending', error_description: 'Waiting for user authorization' },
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

        // Get or create refresh token
        let refreshToken = await getRefreshTokenByAccessToken(token.id)
        if (!refreshToken) {
          refreshToken = await createRefreshToken(
            token.id,
            session.user_uuid!,
            session.game_id,
            'device_auth'
          )
        }

        // Mark session as consumed
        await consumeSession(sessionId)

        // Unreal SDK expects just access_token and refresh_token
        return createCorsResponse({
          access_token: token.id,
          refresh_token: refreshToken.id,
        }, {}, request, true)
      }

      case 'denied':
        return createCorsResponse(
          { error: 'access_denied', error_description: 'User denied authorization' },
          { status: 400 }, request, true
        )

      case 'expired':
        return createCorsResponse(
          { error: 'expired_token', error_description: 'Session has expired' },
          { status: 400 }, request, true
        )

      case 'consumed':
        return createCorsResponse(
          { error: 'invalid_request', error_description: 'Session has already been consumed' },
          { status: 400 }, request, true
        )

      default:
        return createCorsResponse(
          { error: 'server_error', error_description: 'Unknown session status' },
          { status: 500 }, request, true
        )
    }

  } catch (error) {
    console.error('[auth/device/token] Error:', error)
    await captureAuthError(error, "auth_device_token")
    return createCorsResponse(
      { error: 'server_error', error_description: 'Internal server error' },
      { status: 500 }, request, true
    )
  }
}
