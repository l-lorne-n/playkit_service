/**
 * POST /api/device-auth/consent
 *
 * 用户在浏览器中确认授权
 * 需要验证用户已登录
 * - 游戏特定 scope：需要验证是游戏所有者
 * - 全局 developer:full scope：需要验证用户是开发者（拥有至少一个游戏）
 */

import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import {
  getPendingSession,
  authorizeSession,
  denySession,
} from "@/lib/device-auth/session"
import { getDeveloperAccessibleGames, canRequestDeveloperToken, getGameById, getGamesByOwner } from "@playkit/db"
import {
  createPlayerToken,
  createDeveloperTokenWithExpiry,
  createGlobalDeveloperToken,
} from "@playkit/db"
import {
  scopesAreClientDistributable,
  parseScopeRequest,
  scopeSetRequiresOwnership,
} from "@playkit/auth/scopes"
import { captureAuthError } from "@playkit/common/sentry"
// 注意：ensureNewUserBonus 已移除
// 首次登录赠金现在由 player-info 接口处理，每个游戏独立配置
// 参见: lib/db/game-bonus.ts

export async function POST(request: NextRequest) {
  try {
    // 验证用户登录
    const { userId, orgId, orgRole } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: 'unauthorized', error_description: 'User not authenticated' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { session_id, approved } = body

    // Validate initial_balance_usd: must be a positive number within safe range, or undefined
    const raw_balance = body.initial_balance_usd
    const initial_balance_usd = (typeof raw_balance === 'number' && raw_balance > 0 && raw_balance <= 1000 && Number.isFinite(raw_balance))
      ? raw_balance
      : undefined

    // 验证必填参数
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

    // 获取 session
    const session = await getPendingSession(session_id)
    if (!session) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: 'Session not found or expired' },
        { status: 404 }
      )
    }

    // 用户拒绝授权
    if (!approved) {
      await denySession(session_id)
      return NextResponse.json({
        success: true,
        message: 'Authorization denied',
      })
    }

    // Session scope was validated at initiate; re-parse for the mint decision.
    // Fallback to the raw value keeps a legacy single-scope session safe.
    const scopeList = parseScopeRequest(session.scope) ?? [session.scope]
    const requiresOwnership = scopeSetRequiresOwnership(scopeList)

    // Global developer-class scope (no game_id)
    const isGlobalDeveloperScope = !session.game_id && requiresOwnership

    let token

    if (isGlobalDeveloperScope) {
      const ownerId = orgId || userId
      // Global developer scope follows the active workspace. A user must have
      // an eligible developer game in that workspace before minting a global
      // developer token for it.
      const userGames = orgRole === "org:admin"
        ? await getGamesByOwner(ownerId)
        : await getDeveloperAccessibleGames(userId)
      const workspaceGames = userGames.filter((game) =>
        game.owner_id === ownerId &&
        !game.is_suspended &&
        !game.is_hosted &&
        !game.deleted_at
      )
      if (workspaceGames.length === 0) {
        return NextResponse.json(
          {
            error: 'access_denied',
            error_description: 'Only developers who own games can authorize global developer access',
          },
          { status: 403 }
        )
      }

      // Create global developer token with optional custom initial balance
      token = await createGlobalDeveloperToken(
        userId,
        'device_auth',
        scopeList,
        ownerId,
        initial_balance_usd  // Custom initial balance if provided
      )
    } else {
      // Game-specific scope
      const game = await getGameById(session.game_id!)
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

      // Ownership-gated scopes (developer:full and any non-distributable set)
      // require verified developer access to the game.
      if (requiresOwnership) {
        if (!(await canRequestDeveloperToken(userId, session.game_id!, { ownerId: orgId || userId, orgRole }))) {
          return NextResponse.json(
            {
              error: 'access_denied',
              error_description: 'Only eligible game developers can get developer:full scope',
            },
            { status: 403 }
          )
        }
      }

      // 根据 scope 创建对应类型的 token
      if (requiresOwnership) {
        token = await createDeveloperTokenWithExpiry(
          session.game_id!,
          userId,
          'device_auth',
          scopeList,
          game.owner_id,
          initial_balance_usd  // Custom initial balance if provided
        )
      } else {
        // Non-developer scopes are minted as client-distributed keys — keep them
        // within the distributable allowlist (developer:full is gated by
        // canRequestDeveloperToken above, not by the allowlist).
        if (!scopesAreClientDistributable(scopeList)) {
          return NextResponse.json(
            { error: 'invalid_scope', error_description: 'This scope cannot be issued to a distributable key' },
            { status: 403 }
          )
        }
        token = await createPlayerToken(
          session.game_id!,
          userId,
          'device_auth',
          scopeList,
          undefined,  // clientId
          initial_balance_usd  // Custom initial balance if provided
        )
      }
    }

    // 注意：首次登录赠金已移至 player-info 接口
    // 现在每个游戏可独立配置首次登录赠金和每日登录赠金
    // 参见: checkAndGrantWelcomeBonus() 和 checkAndGrantDailyBonus() in lib/db/game-bonus.ts

    // 更新 session 状态为已授权
    await authorizeSession(session_id, userId, token.id)

    return NextResponse.json({
      success: true,
      message: 'Authorization granted. You can close this window.',
    })

  } catch (error) {
    console.error('[device-auth/consent] Error:', error)
    await captureAuthError(error, "device_auth_consent")
    return NextResponse.json(
      { error: 'server_error', error_description: 'Internal server error' },
      { status: 500 }
    )
  }
}
