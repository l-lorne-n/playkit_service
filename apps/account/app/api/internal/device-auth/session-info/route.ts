/**
 * GET /api/internal/device-auth/session-info
 *
 * Get Device Auth Session info for the consent page.
 * Supports global developer scope (no game_id).
 */

import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getPendingSession } from "@/lib/device-auth/session"
import { getGameById, getGames } from "@playkit/db/operations/games"
import { captureAuthError } from "@playkit/common/sentry"
import { SCOPES } from "@/lib/auth/scope"

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const sessionId = searchParams.get('session_id')

    if (!sessionId) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'session_id is required' },
        { status: 400 }
      )
    }

    const session = await getPendingSession(sessionId)
    if (!session) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'Session not found or expired' },
        { status: 404 }
      )
    }

    const isGlobalDeveloperScope = session.scope === SCOPES.DEVELOPER_FULL && !session.game_id

    // auth() throws if clerkMiddleware didn't process this request (rare edge case).
    // Since this endpoint handles unauthenticated users, fall back to userId=null.
    let userId: string | null = null
    try {
      const authResult = await auth()
      userId = authResult.userId
    } catch {
      console.warn('[device-auth/session-info] Clerk auth() unavailable, treating as unauthenticated')
    }

    if (!userId) {
      if (isGlobalDeveloperScope) {
        return NextResponse.json({
          requires_login: true,
          game: { id: 'global', name: 'PlayKit SDK', icon: null, description: null },
          scope: session.scope,
          is_global_scope: true,
        })
      }
      const game = await getGameById(session.game_id!)
      if (!game) {
        return NextResponse.json({ error: 'invalid_request', error_description: 'Game not found' }, { status: 404 })
      }
      return NextResponse.json({
        requires_login: true,
        game: { id: game.id, name: game.name, icon: game.icon_url ?? null, description: game.description },
        scope: session.scope,
      })
    }

    if (isGlobalDeveloperScope) {
      const userGames = await getGames(userId)
      if (!userGames || userGames.length === 0) {
        return NextResponse.json({
          error: 'not_a_developer',
          error_description: 'You are not a developer. Only developers who own games can authorize global developer access.',
          requires_developer: true,
        }, { status: 403 })
      }
      return NextResponse.json({
        requires_consent: true,
        user: { id: userId },
        game: { id: 'global', name: 'PlayKit SDK', icon: null, description: null },
        scope: session.scope,
        is_global_scope: true,
        games_count: userGames.length,
      })
    }

    const game = await getGameById(session.game_id!)
    if (!game) {
      return NextResponse.json({ error: 'invalid_request', error_description: 'Game not found' }, { status: 404 })
    }

    return NextResponse.json({
      requires_consent: true,
      user: { id: userId },
      game: { id: game.id, name: game.name, icon: game.icon_url ?? null, description: game.description },
      scope: session.scope,
    })
  } catch (error) {
    console.error('[device-auth/session-info] Error:', error)
    await captureAuthError(error, "device_auth_session_info")
    return NextResponse.json(
      { error: 'server_error', error_description: 'Internal server error' },
      { status: 500 }
    )
  }
}
