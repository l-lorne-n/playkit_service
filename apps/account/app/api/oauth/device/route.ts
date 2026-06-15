/**
 * POST /api/oauth/device
 *
 * RFC 8628 Section 3.1 - Device Authorization Request
 *
 * Standard OAuth 2.0 Device Authorization endpoint.
 * Creates a device auth session and returns device_code, user_code, and verification URIs.
 *
 * Also supports auto-consent for registered clients with valid client_secret.
 *
 * Request body (application/json):
 *   - client_id: string (optional, for registered client auto-consent)
 *   - client_secret: string (optional, for registered client auto-consent)
 *   - scope: string (default: "player:play")
 *   - game_id: string (optional, required for player:play scope)
 *   - code_challenge: string (PKCE, required)
 *   - code_challenge_method: string (default: "S256")
 *
 * Response (RFC 8628 Section 3.2):
 *   - device_code: string (session_id)
 *   - user_code: string (XXXX-XXXX)
 *   - verification_uri: string (authenticator.playkit.ai/device)
 *   - verification_uri_complete: string (with user_code pre-filled)
 *   - expires_in: number (seconds)
 *   - interval: number (poll interval in seconds)
 *
 * Legacy compatibility fields (non-standard):
 *   - session_id: string (alias for device_code)
 *   - auth_url: string (alias for verification_uri_complete)
 *   - poll_interval: number (alias for interval)
 */

import { NextRequest } from "next/server"
import { createDeviceAuthSession, generateUserCode } from "@/lib/device-auth/session"
import { getGameById } from "@playkit/db"
import { SCOPES } from "@/lib/auth/scope"
import {
  scopesAreClientDistributable,
  parseScopeRequest,
  formatScopeList,
  scopeSetRequiresOwnership,
} from "@playkit/auth/scopes"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { captureAuthError } from "@playkit/common/sentry"
import { verifyClientSecret, canAutoConsent } from "@/lib/registered-clients"
import { createPlayerToken, createDeveloperTokenWithExpiry } from "@playkit/db"
import { createRefreshToken } from "@playkit/db"

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true)
}

function getClientIp(request: NextRequest): string | undefined {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    undefined
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      game_id,
      code_challenge,
      code_challenge_method = 'S256',
      scope: rawScope = SCOPES.PLAYER_PLAY,
      client_id,
      client_secret,
    } = body

    // Parse + validate the requested scope set (RFC6749 space-delimited or array).
    // parseScopeRequest fails closed (returns null) on empty/invalid input.
    const scopeList = parseScopeRequest(rawScope)
    if (!scopeList) {
      return createCorsResponse(
        { error: 'invalid_scope', error_description: `Invalid scope: ${rawScope}` },
        { status: 400 }, request, true
      )
    }
    // Normalized space-delimited string stored in the session and echoed back.
    const scope = formatScopeList(scopeList)

    // The global (no game_id) flow is developer-class only.
    const isGlobalDeveloperScope = !game_id && scopeSetRequiresOwnership(scopeList)

    // Validate required params
    if (!game_id && !isGlobalDeveloperScope) {
      return createCorsResponse(
        { error: 'invalid_request', error_description: 'game_id is required (except for developer:full scope)' },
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

    // Verify game exists
    let game: Awaited<ReturnType<typeof getGameById>> = null
    if (game_id) {
      game = await getGameById(game_id)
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
    }

    // === Registered Client Auto-Consent ===
    if (client_id && client_secret) {
      const isValidSecret = await verifyClientSecret(client_id, client_secret)
      if (!isValidSecret) {
        return createCorsResponse(
          { error: 'invalid_client', error_description: 'Invalid client credentials' },
          { status: 401 }, request, true
        )
      }

      const autoConsentCheck = await canAutoConsent(client_id, game_id, scope)
      if (autoConsentCheck.allowed) {
        if (isGlobalDeveloperScope) {
          return createCorsResponse(
            { error: 'invalid_request', error_description: 'Global developer scope requires user authentication' },
            { status: 400 }, request, true
          )
        }

        const requiresOwnership = scopeSetRequiresOwnership(scopeList)
        let token
        if (requiresOwnership) {
          token = await createDeveloperTokenWithExpiry(game_id, 'auto_consent', 'auto_consent', scopeList, game?.owner_id, undefined, client_id)
        } else {
          // Non-developer scopes become client-distributed keys — keep them
          // within the distributable allowlist (developer:full is gated by
          // canAutoConsent / allowed_scopes, not by the allowlist).
          if (!scopesAreClientDistributable(scopeList)) {
            return createCorsResponse(
              { error: 'invalid_scope', error_description: 'This scope cannot be issued to a distributable key' },
              { status: 403 }, request, true
            )
          }
          token = await createPlayerToken(game_id, 'auto_consent', 'auto_consent', scopeList, client_id)
        }

        const refreshToken = await createRefreshToken(token.id, 'auto_consent', game_id, 'auto_consent')

        const expiresIn = token.expires_at
          ? Math.floor((new Date(token.expires_at).getTime() - Date.now()) / 1000)
          : 604800

        const refreshExpiresIn = refreshToken.expires_at
          ? Math.floor((new Date(refreshToken.expires_at).getTime() - Date.now()) / 1000)
          : 2592000

        return createCorsResponse({
          access_token: token.id,
          token_type: 'Bearer',
          expires_in: expiresIn,
          refresh_token: refreshToken.id,
          refresh_expires_in: refreshExpiresIn,
          scope,
          auto_consented: true,
        }, {}, request, true)
      }
    }

    // === Standard Device Auth Flow ===
    const userCode = generateUserCode()

    const session = await createDeviceAuthSession({
      gameId: game_id || null,
      codeChallenge: code_challenge,
      codeChallengeMethod: code_challenge_method,
      scope,
      clientIp: getClientIp(request),
      clientUserAgent: request.headers.get('user-agent') || undefined,
      clientId: client_id,
      sdkType: request.headers.get('x-sdk-type') || undefined,
      userCode,
    })

    const baseUrl = process.env.NEXT_PUBLIC_AUTHENTICATOR_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://authenticator.playkit.ai'

    // RFC 8628 verification_uri_complete: consent page with session pre-filled
    const verificationUriComplete = `${baseUrl}/oauth/authorize?` + new URLSearchParams({
      session_id: session.id,
      flow: 'device',
    }).toString()

    // RFC 8628 verification_uri: device code entry page
    const verificationUri = `${baseUrl}/device`

    const expiresIn = Math.floor(
      (new Date(session.expires_at).getTime() - Date.now()) / 1000
    )

    return createCorsResponse({
      // RFC 8628 standard fields
      device_code: session.id,
      user_code: userCode,
      verification_uri: verificationUri,
      verification_uri_complete: verificationUriComplete,
      expires_in: expiresIn,
      interval: session.poll_interval_seconds,

      // Legacy compatibility fields
      session_id: session.id,
      auth_url: verificationUriComplete,
      poll_interval: session.poll_interval_seconds,

      // Extra info
      game: game ? {
        id: game.id,
        name: game.name,
        icon: game.icon || null,
        description: game.description || null,
      } : null,
    }, {}, request, true)

  } catch (error) {
    console.error('[oauth/device] Error:', error)
    await captureAuthError(error, "oauth_device")
    return createCorsResponse(
      { error: 'server_error', error_description: 'Internal server error' },
      { status: 500 }, request, true
    )
  }
}
