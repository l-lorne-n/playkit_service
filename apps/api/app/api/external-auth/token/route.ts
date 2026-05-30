/**
 * POST /api/external-auth/token
 *
 * OAuth authorization code exchange for the JS SDK's ExternalAuthFlowManager.
 * The "code" is a device_auth_session ID. Verifies PKCE and returns tokens.
 *
 * Request:  { grant_type: "authorization_code", code, code_verifier, redirect_uri }
 * Response: { access_token, token_type, expires_in, refresh_token, scope }
 */

import { NextRequest } from "next/server"
import {
  getDeviceAuthSession,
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
    const { grant_type, code, code_verifier, redirect_uri } = body

    // Validate parameters
    if (grant_type !== 'authorization_code') {
      return createCorsResponse(
        { error: 'unsupported_grant_type', error_description: 'Only authorization_code grant type is supported' },
        { status: 400 }, request, true
      )
    }

    if (!code) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'code is required' },
        { status: 400 }, request, true
      )
    }

    if (!code_verifier) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'code_verifier is required' },
        { status: 400 }, request, true
      )
    }

    // Look up session by code (session ID)
    const session = await getDeviceAuthSession(code)
    if (!session) {
      return createCorsResponse(
        { error: 'invalid_grant', error_description: 'Invalid or expired authorization code' },
        { status: 400 }, request, true
      )
    }

    // Session must be authorized
    if (session.status !== 'authorized') {
      return createCorsResponse(
        { error: 'invalid_grant', error_description: `Session is ${session.status}, not authorized` },
        { status: 400 }, request, true
      )
    }

    // Check expiry
    if (new Date(session.expires_at) <= new Date()) {
      return createCorsResponse(
        { error: 'invalid_grant', error_description: 'Authorization code has expired' },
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

    // Get token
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
        'external_auth'
      )
    }

    // Mark session as consumed
    await consumeSession(code)

    // Calculate expiry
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

  } catch (error) {
    console.error('[external-auth/token] Error:', error)
    await captureAuthError(error, "external_auth_token")
    return createCorsResponse(
      { error: 'server_error', error_description: 'Internal server error' },
      { status: 500 }, request, true
    )
  }
}
