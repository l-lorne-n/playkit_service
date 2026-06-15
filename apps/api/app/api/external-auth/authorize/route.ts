/**
 * POST /api/external-auth/authorize
 *
 * Creates a device-auth session and immediately authorizes it.
 * Used by the external-auth popup page after Clerk authentication.
 *
 * Requires: Clerk session (user must be logged in)
 * Request:  { game_id, code_challenge, code_challenge_method, scope }
 * Response: { session_id } (used as authorization "code" in postMessage)
 */

import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { createDeviceAuthSession, authorizeSession } from "@/lib/device-auth/session"
import { canRequestDeveloperToken, getGameById } from "@playkit/db"
import { createPlayerToken, createDeveloperTokenWithExpiry } from "@playkit/db"
import { isValidScope, SCOPES, getTokenTypeForScope } from "@/lib/auth/scope"
import { scopesAreClientDistributable } from "@playkit/auth/scopes"
import { TokenScope } from "@playkit/db"
import { captureAuthError } from "@playkit/common/sentry"

export async function POST(request: NextRequest) {
  try {
    const { userId, orgId, orgRole } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: 'unauthorized', error_description: 'User not authenticated' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const {
      game_id,
      code_challenge,
      code_challenge_method = 'S256',
      scope = SCOPES.PLAYER_PLAY,
    } = body

    if (!game_id) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'game_id is required' },
        { status: 400 }
      )
    }

    if (!code_challenge) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'code_challenge is required' },
        { status: 400 }
      )
    }

    if (!isValidScope(scope)) {
      return NextResponse.json(
        { error: 'invalid_scope', error_description: `Invalid scope: ${scope}` },
        { status: 400 }
      )
    }

    // Verify game
    const game = await getGameById(game_id)
    if (!game) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'Game not found' },
        { status: 404 }
      )
    }

    if (game.is_suspended) {
      return NextResponse.json(
        { error: 'access_denied', error_description: 'Game is suspended' },
        { status: 403 }
      )
    }

    // Create device-auth session
    const session = await createDeviceAuthSession({
      gameId: game_id,
      codeChallenge: code_challenge,
      codeChallengeMethod: code_challenge_method,
      scope: scope as TokenScope,
    })

    // Create token
    const tokenType = getTokenTypeForScope(scope as TokenScope)
    let token

    if (tokenType === 'developer') {
      if (!(await canRequestDeveloperToken(userId, game_id, { ownerId: orgId || userId, orgRole }))) {
        return NextResponse.json(
          { error: 'access_denied', error_description: 'Only eligible game developers can get developer scope' },
          { status: 403 }
        )
      }
      token = await createDeveloperTokenWithExpiry(
        game_id, userId, 'external_auth', [scope as TokenScope], game.owner_id
      )
    } else {
      // Non-developer scopes are minted as client-distributed keys — keep them
      // within the distributable allowlist (developer:full is gated by
      // canRequestDeveloperToken above, not by the allowlist).
      if (!scopesAreClientDistributable([scope as TokenScope])) {
        return NextResponse.json(
          { error: 'invalid_scope', error_description: 'This scope cannot be issued to a distributable key' },
          { status: 403 }
        )
      }
      token = await createPlayerToken(
        game_id, userId, 'external_auth', [scope as TokenScope]
      )
    }

    // Authorize session
    await authorizeSession(session.id, userId, token.id)

    return NextResponse.json({ session_id: session.id })

  } catch (error) {
    console.error('[external-auth/authorize] Error:', error)
    await captureAuthError(error, "external_auth_authorize")
    return NextResponse.json(
      { error: 'server_error', error_description: 'Internal server error' },
      { status: 500 }
    )
  }
}
