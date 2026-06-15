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
import { getGameById, canRequestDeveloperToken } from "@playkit/db"
import {
  createPlayerToken,
  createDeveloperTokenWithExpiry,
} from "@playkit/db"
import {
  scopesAreClientDistributable,
  parseScopeRequest,
  scopeSetRequiresOwnership,
} from "@playkit/auth/scopes"
import { parseSpendLimit, SPEND_MIN_USD, SPEND_MAX_USD } from "@/lib/device-auth/spend-limits"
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
    const { session_id, approved, initial_balance_usd, game_id } = body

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

    // Every token issued through consent carries an explicit spend cap.
    const spendLimit = parseSpendLimit(initial_balance_usd)
    if (spendLimit === null) {
      return NextResponse.json(
        { error: 'invalid_request', error_description: `initial_balance_usd is required and must be between ${SPEND_MIN_USD} and ${SPEND_MAX_USD}` },
        { status: 400 }
      )
    }

    // The session scope was validated + normalized at initiate; the fallback
    // keeps a malformed legacy value safe.
    const scopeList = parseScopeRequest(session.scope) ?? [session.scope]
    const requiresOwnership = scopeSetRequiresOwnership(scopeList)

    const isGlobalDeveloperScope = requiresOwnership && !session.game_id
    let token

    if (isGlobalDeveloperScope) {
      // Sessions without a game no longer mint account-level (game_id=NULL)
      // tokens: the user picks exactly one game at consent and the token is
      // bound to it.
      if (typeof game_id !== 'string' || !game_id) {
        return NextResponse.json(
          { error: 'invalid_request', error_description: 'game_id is required: select the game to authorize' },
          { status: 400 }
        )
      }
      const allowed = await canRequestDeveloperToken(userId, game_id, { ownerId: orgId || userId, orgRole })
      if (!allowed) {
        return NextResponse.json(
          { error: 'access_denied', error_description: 'You do not have developer access to this game' },
          { status: 403 }
        )
      }
      const game = await getGameById(game_id)
      if (!game) {
        return NextResponse.json({ error: 'invalid_request', error_description: 'Game not found' }, { status: 404 })
      }
      if (game.is_suspended) {
        return NextResponse.json({ error: 'access_denied', error_description: 'Game is suspended' }, { status: 403 })
      }
      token = await createDeveloperTokenWithExpiry(game_id, userId, 'device_auth', scopeList, game.owner_id, spendLimit)
    } else {
      // The session is already bound to a game — the consent step must not
      // rebind it.
      if (typeof game_id === 'string' && game_id && game_id !== session.game_id) {
        return NextResponse.json(
          { error: 'invalid_request', error_description: 'game_id does not match this authorization request' },
          { status: 400 }
        )
      }
      const game = await getGameById(session.game_id!)
      if (!game) {
        return NextResponse.json({ error: 'invalid_request', error_description: 'Game not found' }, { status: 404 })
      }
      if (game.is_suspended) {
        return NextResponse.json({ error: 'access_denied', error_description: 'Game is suspended' }, { status: 403 })
      }
      if (requiresOwnership) {
        const allowed = await canRequestDeveloperToken(userId, game.id, { ownerId: orgId || userId, orgRole })
        if (!allowed) {
          return NextResponse.json(
            { error: 'access_denied', error_description: 'You do not have developer access to this game' },
            { status: 403 }
          )
        }
      }

      if (requiresOwnership) {
        token = await createDeveloperTokenWithExpiry(session.game_id!, userId, 'device_auth', scopeList, game.owner_id, spendLimit)
      } else {
        // Non-developer scopes are minted as client-distributed keys (the SDK
        // hands them to end users). Keep them within the distributable allowlist
        // so a write / credential / mint scope can never ride on a player key.
        // developer:full is exempt above — it is gated by canRequestDeveloperToken,
        // not by the allowlist.
        if (!scopesAreClientDistributable(scopeList)) {
          return NextResponse.json(
            { error: 'invalid_scope', error_description: 'This scope cannot be issued to a distributable key' },
            { status: 403 }
          )
        }
        token = await createPlayerToken(session.game_id!, userId, 'device_auth', scopeList, undefined, spendLimit)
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
