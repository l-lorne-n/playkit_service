/**
 * GET /api/device-auth/session-info
 *
 * 获取 Device Auth Session 信息，用于授权页面显示
 * 支持全局开发者 scope（无 game_id）
 */

import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getPendingSession } from "@/lib/device-auth/session"
import { getGameById, getGamesByOwner } from "@playkit/db/operations/games"
import { getDeveloperAccessibleGames } from "@playkit/db/operations/game-members"
import { captureAuthError } from "@playkit/common/sentry"
import { SCOPES } from "@/lib/auth/scope"
import { parseScopeRequest } from "@playkit/auth/scopes"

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

    // 获取 session
    const session = await getPendingSession(sessionId)
    if (!session) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'Session not found or expired' },
        { status: 404 }
      )
    }

    // Check if this is global developer scope (no game_id)
    const isGlobalDeveloperScope = session.scope === SCOPES.DEVELOPER_FULL && !session.game_id

    // Parsed scope set for the consent page (back-compat: `scope` string stays).
    // Session was validated at initiate; fallback keeps a legacy session safe.
    const scopes = parseScopeRequest(session.scope) ?? [session.scope]

    // 检查用户登录状态
    // auth() throws if clerkMiddleware didn't process this request (rare edge case).
    // Since this endpoint handles unauthenticated users, fall back to userId=null.
    let userId: string | null = null
    let orgId: string | null = null
    let orgRole: string | null = null
    try {
      const authResult = await auth()
      userId = authResult.userId ?? null
      orgId = authResult.orgId ?? null
      orgRole = authResult.orgRole ?? null
    } catch {
      console.warn('[device-auth/session-info] Clerk auth() unavailable, treating as unauthenticated')
    }

    if (!userId) {
      // User needs to login first
      if (isGlobalDeveloperScope) {
        // For global scope, show a generic "PlayKit SDK" as the requesting app
        return NextResponse.json({
          requires_login: true,
          game: {
            id: 'global',
            name: 'PlayKit SDK',
            icon: null,
            description: null,
          },
          scope: session.scope,
          scopes,
          is_global_scope: true,
        })
      }

      // Game-specific scope
      const game = await getGameById(session.game_id!)
      if (!game) {
        return NextResponse.json(
          { error: 'invalid_request', error_description: 'Game not found' },
          { status: 404 }
        )
      }

      return NextResponse.json({
        requires_login: true,
        game: {
          id: game.id,
          name: game.name,
          icon: null,
          description: game.description,
        },
        scope: session.scope,
        scopes,
      })
    }

    // User is logged in
    if (isGlobalDeveloperScope) {
      // Eligibility matches the account-app consent flow: games the user owns
      // personally or collaborates on (game_members owner/editor).
      const userGames = orgId && orgRole === "org:admin"
        ? (await getGamesByOwner(orgId)).filter((game) =>
            !game.is_suspended &&
            !game.is_hosted &&
            !game.deleted_at
          )
        : await getDeveloperAccessibleGames(userId)

      if (!userGames || userGames.length === 0) {
        // User is not a developer - return 403 error
        return NextResponse.json({
          error: 'not_a_developer',
          error_description: 'You are not a developer. Only developers who own games can authorize global developer access.',
          requires_developer: true,
        }, { status: 403 })
      }

      // User is a developer - show consent page with global scope warning
      return NextResponse.json({
        requires_consent: true,
        user: { id: userId },
        game: {
          id: 'global',
          name: 'PlayKit SDK',
          icon: null,
          description: null,
        },
        scope: session.scope,
        scopes,
        is_global_scope: true,
        games_count: userGames.length,
      })
    }

    // Game-specific scope
    const game = await getGameById(session.game_id!)
    if (!game) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'Game not found' },
        { status: 404 }
      )
    }

    // 用户已登录，需要同意授权
    return NextResponse.json({
      requires_consent: true,
      user: { id: userId },
      game: {
        id: game.id,
        name: game.name,
        icon: null,
        description: game.description,
      },
      scope: session.scope,
      scopes,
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
