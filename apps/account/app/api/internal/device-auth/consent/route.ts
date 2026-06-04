/**
 * POST /api/internal/device-auth/consent
 *
 * User confirms or denies authorization in the browser.
 * Requires Clerk authentication.
 */

import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import {
  getPendingSession,
  authorizeSession,
  denySession,
} from "@/lib/device-auth/session"
import { getGameById, getGames } from "@playkit/db"
import {
  createPlayerToken,
  createDeveloperTokenWithExpiry,
  createGlobalDeveloperToken,
} from "@playkit/db"
import { SCOPES, getTokenTypeForScope } from "@/lib/auth/scope"
import { captureAuthError } from "@playkit/common/sentry"

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: 'unauthorized', error_description: 'User not authenticated' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { session_id, approved, initial_balance_usd } = body

    if (!session_id) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'session_id is required' },
        { status: 400 }
      )
    }

    if (typeof approved !== 'boolean') {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'approved must be a boolean' },
        { status: 400 }
      )
    }

    const session = await getPendingSession(session_id)
    if (!session) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'Session not found or expired' },
        { status: 404 }
      )
    }

    if (!approved) {
      await denySession(session_id)
      return NextResponse.json({ success: true, message: 'Authorization denied' })
    }

    const isGlobalDeveloperScope = session.scope === SCOPES.DEVELOPER_FULL && !session.game_id
    let token

    if (isGlobalDeveloperScope) {
      const userGames = await getGames(userId)
      if (!userGames || userGames.length === 0) {
        return NextResponse.json(
          { error: 'access_denied', error_description: 'Only developers who own games can authorize global developer access' },
          { status: 403 }
        )
      }
      token = await createGlobalDeveloperToken(userId, 'device_auth', [session.scope], undefined, initial_balance_usd)
    } else {
      const game = await getGameById(session.game_id!)
      if (!game) {
        return NextResponse.json({ error: 'invalid_request', error_description: 'Game not found' }, { status: 404 })
      }
      if (game.is_suspended) {
        return NextResponse.json({ error: 'access_denied', error_description: 'Game is suspended' }, { status: 403 })
      }
      if (session.scope === SCOPES.DEVELOPER_FULL && game.owner_id !== userId) {
        return NextResponse.json(
          { error: 'access_denied', error_description: 'Only game owner can get developer:full scope' },
          { status: 403 }
        )
      }

      const tokenType = getTokenTypeForScope(session.scope)
      if (tokenType === 'developer') {
        token = await createDeveloperTokenWithExpiry(session.game_id!, userId, 'device_auth', [session.scope], undefined, initial_balance_usd)
      } else {
        token = await createPlayerToken(session.game_id!, userId, 'device_auth', [session.scope])
      }
    }

    await authorizeSession(session_id, userId, token.id)

    return NextResponse.json({ success: true, message: 'Authorization granted. You can close this window.' })
  } catch (error) {
    console.error('[device-auth/consent] Error:', error)
    await captureAuthError(error, "device_auth_consent")
    return NextResponse.json(
      { error: 'server_error', error_description: 'Internal server error' },
      { status: 500 }
    )
  }
}
