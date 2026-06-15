/**
 * GET /api/internal/device-auth/session-info
 *
 * Get Device Auth Session info for the consent page.
 * Supports global developer scope (no game_id).
 */

import { NextRequest, NextResponse } from "next/server"
import { auth, clerkClient } from "@clerk/nextjs/server"
import { getPendingSession } from "@/lib/device-auth/session"
import { getGameById, getGamesByOwner } from "@playkit/db/operations/games"
import { getDeveloperAccessibleGames } from "@playkit/db/operations/game-members"
import { captureAuthError } from "@playkit/common/sentry"
import { SCOPES } from "@/lib/auth/scope"
import { parseScopeRequest } from "@playkit/auth/scopes"
import { spendPolicyFor } from "@/lib/device-auth/spend-limits"

interface WorkspaceGames {
  id: string
  kind: 'personal' | 'org' | 'shared'
  name: string | null
  games: Array<{ id: string; name: string; icon: string | null; role: string }>
}

/**
 * Group the user's developer-token-eligible games by owner workspace:
 * personal first, then each Clerk org (named), then collaborations on other
 * users' personal games ("shared with me").
 */
async function buildWorkspaces(userId: string): Promise<WorkspaceGames[]> {
  const accessible = await getDeveloperAccessibleGames(userId)

  let orgNames = new Map<string, string>()
  let orgMemberships: any[] = []
  try {
    const clerk = await clerkClient()
    const memberships = await clerk.users.getOrganizationMembershipList({ userId, limit: 200 })
    orgMemberships = memberships.data
    orgNames = new Map(memberships.data.map((m) => [m.organization.id, m.organization.name]))
  } catch {
    // Org names are cosmetic — fall back to grouping without them.
  }

  const byId = new Map(accessible.map((game) => [game.id, game]))
  for (const membership of orgMemberships) {
    if (membership.role !== "org:admin") continue
    const orgGames = await getGamesByOwner(membership.organization.id).catch(() => [])
    for (const game of orgGames) {
      if (game.is_suspended || game.is_hosted || game.deleted_at || byId.has(game.id)) {
        continue
      }
      byId.set(game.id, { ...game, game_role: "owner" })
    }
  }

  const allAccessible = [...byId.values()]
  if (allAccessible.length === 0) return []

  const personal: WorkspaceGames = { id: userId, kind: 'personal', name: null, games: [] }
  const shared: WorkspaceGames = { id: 'shared', kind: 'shared', name: null, games: [] }
  const orgs = new Map<string, WorkspaceGames>()

  for (const game of allAccessible) {
    const entry = { id: game.id, name: game.name, icon: game.icon_url ?? null, role: game.game_role }
    const owner = game.owner_id ?? ''
    if (owner === userId) {
      personal.games.push(entry)
    } else if (owner.startsWith('org_')) {
      let ws = orgs.get(owner)
      if (!ws) {
        ws = { id: owner, kind: 'org', name: orgNames.get(owner) ?? null, games: [] }
        orgs.set(owner, ws)
      }
      ws.games.push(entry)
    } else {
      shared.games.push(entry)
    }
  }

  const out: WorkspaceGames[] = []
  if (personal.games.length > 0) out.push(personal)
  out.push(...orgs.values())
  if (shared.games.length > 0) out.push(shared)
  return out
}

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
    // The session.scope is the normalized RFC6749 space-delimited grant recorded
    // at initiate. Expand it to a per-capability list for the consent page; fall
    // back to the raw single string if (legacy) it isn't parseable.
    const scopes = parseScopeRequest(session.scope) ?? [session.scope]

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
          scopes,
          is_global_scope: true,
        })
      }
      const game = await getGameById(session.game_id!)
      if (!game) {
        return NextResponse.json({ error: 'invalid_request', error_description: 'Game not found' }, { status: 404 })
      }
      return NextResponse.json({
        requires_login: true,
        game: { id: game.id, name: game.name, icon: game.icon_url ?? null, description: game.description, promo_image_url: game.promo_image_url ?? null },
        scope: session.scope,
        scopes,
      })
    }

    if (isGlobalDeveloperScope) {
      const workspaces = await buildWorkspaces(userId)
      if (workspaces.length === 0) {
        return NextResponse.json({
          error: 'not_a_developer',
          error_description: 'You are not a developer. Only developers who own or collaborate on games can authorize developer access.',
          requires_developer: true,
        }, { status: 403 })
      }
      return NextResponse.json({
        requires_consent: true,
        user: { id: userId },
        game: { id: 'global', name: 'PlayKit SDK', icon: null, description: null },
        scope: session.scope,
        scopes,
        is_global_scope: true,
        workspaces,
        spend: spendPolicyFor('developer'),
      })
    }

    const game = await getGameById(session.game_id!)
    if (!game) {
      return NextResponse.json({ error: 'invalid_request', error_description: 'Game not found' }, { status: 404 })
    }

    return NextResponse.json({
      requires_consent: true,
      user: { id: userId },
      game: { id: game.id, name: game.name, icon: game.icon_url ?? null, description: game.description, promo_image_url: game.promo_image_url ?? null },
      scope: session.scope,
      scopes,
      spend: spendPolicyFor(session.scope === SCOPES.DEVELOPER_FULL ? 'developer' : 'player'),
      // 发起方 SDK（initiate 时落库，不可由前端伪造）——consent 页据此给"如何切换游戏"的针对性指引
      sdk_type: session.sdk_type ?? null,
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
