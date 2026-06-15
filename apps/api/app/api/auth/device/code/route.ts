/**
 * POST /api/auth/device/code
 *
 * RFC 8628 Device Authorization Request (Unreal SDK compatible)
 *
 * Maps Unreal SDK's field naming convention to the internal device-auth/initiate logic.
 * Request:  { client_id, scope, code_challenge, code_challenge_method }
 * Response: { device_code, user_code, verification_uri, interval, expires_in }
 */

import { NextRequest } from "next/server"
import { createDeviceAuthSession } from "@/lib/device-auth/session"
import { getGameById } from "@playkit/db"
import { SCOPES } from "@/lib/auth/scope"
import { parseScopeRequest, formatScopeList } from "@playkit/auth/scopes"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { captureAuthError } from "@playkit/common/sentry"

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true)
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      client_id: gameId,
      scope: rawScope = SCOPES.PLAYER_PLAY,
      code_challenge,
      code_challenge_method = 'S256',
    } = body

    // Validate required parameters
    if (!gameId) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'client_id is required' },
        { status: 400 }, request, true
      )
    }

    if (!code_challenge) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'code_challenge is required' },
        { status: 400 }, request, true
      )
    }

    if (code_challenge_method !== 'S256') {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'Only S256 code_challenge_method is supported' },
        { status: 400 }, request, true
      )
    }

    // Parse + validate the requested scope set (fails closed on empty/invalid).
    const scopeList = parseScopeRequest(rawScope)
    if (!scopeList) {
      return createCorsResponse(
        { error: 'invalid_scope', error_description: `Invalid scope: ${rawScope}` },
        { status: 400 }, request, true
      )
    }
    const scope = formatScopeList(scopeList)

    // Verify game exists and is not suspended
    const game = await getGameById(gameId)
    if (!game) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'Game not found' },
        { status: 404 }, request, true
      )
    }

    if (game.is_suspended) {
      return createCorsResponse(
        { error: 'access_denied', error_description: 'Game is suspended' },
        { status: 403 }, request, true
      )
    }

    // Create device auth session
    const session = await createDeviceAuthSession({
      gameId,
      codeChallenge: code_challenge,
      codeChallengeMethod: code_challenge_method,
      scope,
      clientIp: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        request.headers.get('x-real-ip') || undefined,
      clientUserAgent: request.headers.get('user-agent') || undefined,
      sdkType: request.headers.get('x-sdk-type') || undefined,
    })

    // Build verification URI (points to account app)
    const baseUrl = process.env.NEXT_PUBLIC_AUTHENTICATOR_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://authenticator.playkit.ai'
    const verificationUri = `${baseUrl}/oauth/authorize?session_id=${session.id}&flow=device`

    // Calculate expires_in
    const expiresIn = Math.floor(
      (new Date(session.expires_at).getTime() - Date.now()) / 1000
    )

    // Return RFC 8628 standard field names (what Unreal SDK expects)
    return createCorsResponse({
      device_code: session.id,
      user_code: session.id.slice(-8).toUpperCase(), // Derived from session ID
      verification_uri: verificationUri,
      interval: session.poll_interval_seconds,
      expires_in: expiresIn,
    }, {}, request, true)

  } catch (error) {
    console.error('[auth/device/code] Error:', error)
    await captureAuthError(error, "auth_device_code")
    return createCorsResponse(
      { error: 'server_error', error_description: 'Internal server error' },
      { status: 500 }, request, true
    )
  }
}
