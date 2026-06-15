import { type NextRequest, NextResponse } from "next/server"
import {
  getTokenById,
  getDeveloperTokensByGameAndUser,
  getGameMembership,
  getGameTokens,
  createDeveloperToken,
  regenerateTokenByOwner,
  updateTokenNameByOwner,
  deleteTokenByOwner,
} from "@playkit/db"
import { hasScope } from "@playkit/auth/scopes"
import { requirePlatformRole } from "@/utils/roles"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { getOwnerContext } from "@/utils/owner"
import { gateGameAccess } from "@/app/api/_lib/game-gate"
import { looksLikeDeveloperToken } from "@/lib/utils/uuid-validator"

function tokenNotFoundResponse() {
  return NextResponse.json(
    { error: getErrorMessage(ERROR_CODES.AUTH_INVALID_TOKEN), code: ERROR_CODES.AUTH_INVALID_TOKEN },
    { status: 404 },
  )
}

async function loadGameDeveloperToken(tokenId: string, gameId: string, ownerId: string) {
  const token = await getTokenById(tokenId)
  if (!token || !looksLikeDeveloperToken(token.id) || token.game_id !== gameId) {
    return null
  }
  if (token.owner_id && token.owner_id !== ownerId) {
    return null
  }
  return token
}

async function canMutateToken(args: {
  platformAdmin: boolean
  userId: string
  orgRole: string | null
  gameId: string
  token: Awaited<ReturnType<typeof getTokenById>>
}) {
  if (args.platformAdmin) return true
  if (!args.token) return false
  const gameRole = await getGameMembership(args.gameId, args.userId)
  return hasScope(
    { userId: args.userId, orgRole: args.orgRole, gameRole },
    "token:revoke",
    {
      gameId: args.gameId,
      tokenCreatedBy: args.token.created_by ?? args.token.user_uuid,
    },
  )
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ gameId: string }> }) {
  try {
    const { userId, userRole } = await requirePlatformRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    const { gameId } = await params
    const { ownerId, orgRole } = await getOwnerContext()

    const g = await gateGameAccess({
      gameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "token:read",
    })
    if (!g.ok) return g.response

    // Anyone with the unrestricted `token:revoke` scope (admin OR per-game
    // owner) sees every token row. Editors only have `token:revoke_own`, so
    // their list is filtered to tokens they created. Platform staff sees all
    // via the gate's bypass.
    let seesAllTokens = g.platformAdmin
    if (!seesAllTokens) {
      const gameRole = await getGameMembership(gameId, userId)
      seesAllTokens = hasScope({ userId, orgRole, gameRole }, "token:revoke", { gameId })
    }

    const tokens = seesAllTokens
      ? (await getGameTokens(gameId)).filter((t) => looksLikeDeveloperToken(t.id) && t.is_active)
      : await getDeveloperTokensByGameAndUser(gameId, userId)

    return NextResponse.json(tokens)
  } catch (error) {
    console.error("[SERVER] Failed to fetch tokens:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
        { status: 403 },
      )
    }
    await captureApiError(error, "/api/games/[gameId]/tokens", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ gameId: string }> }) {
  try {
    const { userId, userRole } = await requirePlatformRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    const { gameId } = await params
    const { name, maxBudget } = await request.json()
    const { ownerId, orgRole } = await getOwnerContext()

    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.TOKEN_NAME_REQUIRED), code: ERROR_CODES.TOKEN_NAME_REQUIRED },
        { status: 400 },
      )
    }

    let initialBalanceUsd: number | undefined
    if (maxBudget !== undefined && maxBudget !== null && maxBudget !== "") {
      const budgetValue = parseFloat(maxBudget)
      if (isNaN(budgetValue) || budgetValue <= 0) {
        return NextResponse.json(
          { error: "Invalid budget value. Must be a positive number.", code: ERROR_CODES.INVALID_ACTION },
          { status: 400 },
        )
      }
      initialBalanceUsd = budgetValue
    }

    const g = await gateGameAccess({
      gameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "token:create",
      requireModifiable: true,
    })
    if (!g.ok) return g.response

    // Check token limit (max 5 per user per game)
    const existingTokens = await getDeveloperTokensByGameAndUser(gameId, userId)
    if (existingTokens.length >= 5) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.TOKEN_LIMIT_REACHED), code: ERROR_CODES.TOKEN_LIMIT_REACHED },
        { status: 400 },
      )
    }

    const token = await createDeveloperToken(gameId, userId, name.trim(), undefined, undefined, initialBalanceUsd)
    return NextResponse.json(token, { status: 201 })
  } catch (error) {
    console.error("[SERVER] Failed to create token:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
        { status: 403 },
      )
    }
    await captureApiError(error, "/api/games/[gameId]/tokens", "POST")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ gameId: string }> }) {
  try {
    const { userId, userRole } = await requirePlatformRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    const { gameId } = await params
    const { tokenId, action, name, balance } = await request.json()
    const { ownerId, orgRole } = await getOwnerContext()

    if (!tokenId || !action) {
      return NextResponse.json(
        { error: "Token ID and action are required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 },
      )
    }

    // Gate at game:edit first, then enforce per-token authority below:
    // workspace admins / per-game owners can manage every token, editors only
    // satisfy token:revoke through token:revoke_own when they created it.
    const g = await gateGameAccess({
      gameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "game:edit",
      requireModifiable: true,
    })
    if (!g.ok) return g.response

    const token = await loadGameDeveloperToken(tokenId, gameId, g.game.owner_id)
    if (!token) return tokenNotFoundResponse()
    const canMutate = await canMutateToken({
      platformAdmin: g.platformAdmin,
      userId,
      orgRole,
      gameId,
      token,
    })
    if (!canMutate) return tokenNotFoundResponse()

    if (action === "rename") {
      if (!name || typeof name !== "string" || name.trim().length === 0) {
        return NextResponse.json(
          { error: getErrorMessage(ERROR_CODES.TOKEN_NAME_REQUIRED), code: ERROR_CODES.TOKEN_NAME_REQUIRED },
          { status: 400 },
        )
      }
      const updatedToken = await updateTokenNameByOwner(tokenId, name.trim(), g.game.owner_id)
      return NextResponse.json(updatedToken)
    } else if (action === "regenerate") {
      const regeneratedToken = await regenerateTokenByOwner(tokenId, g.game.owner_id)
      return NextResponse.json(regeneratedToken)
    } else if (action === "setBalance") {
      const balanceValue = parseFloat(balance)
      if (isNaN(balanceValue) || balanceValue < 0) {
        return NextResponse.json(
          { error: "Invalid balance value. Must be a non-negative number.", code: ERROR_CODES.INVALID_ACTION },
          { status: 400 },
        )
      }
      const { setTokenBalance } = await import("@playkit/db/operations/token-balance")
      await setTokenBalance(tokenId, balanceValue)
      return NextResponse.json({ success: true, balance: balanceValue })
    } else {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.INVALID_ACTION), code: ERROR_CODES.INVALID_ACTION },
        { status: 400 },
      )
    }
  } catch (error) {
    console.error("[SERVER] Failed to update token:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
        { status: 403 },
      )
    }
    await captureApiError(error, "/api/games/[gameId]/tokens", "PUT")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ gameId: string }> }) {
  try {
    const { userId, userRole } = await requirePlatformRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    const { gameId } = await params
    const { tokenId } = await request.json()
    const { ownerId, orgRole } = await getOwnerContext()

    if (!tokenId) {
      return NextResponse.json({ error: "Token ID is required", code: ERROR_CODES.MISSING_PARAMS }, { status: 400 })
    }

    const g = await gateGameAccess({
      gameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "game:edit",
      requireModifiable: true,
    })
    if (!g.ok) return g.response

    const token = await loadGameDeveloperToken(tokenId, gameId, g.game.owner_id)
    if (!token) return tokenNotFoundResponse()
    const canMutate = await canMutateToken({
      platformAdmin: g.platformAdmin,
      userId,
      orgRole,
      gameId,
      token,
    })
    if (!canMutate) return tokenNotFoundResponse()

    await deleteTokenByOwner(tokenId, g.game.owner_id)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("[SERVER] Failed to delete token:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
        { status: 403 },
      )
    }
    await captureApiError(error, "/api/games/[gameId]/tokens", "DELETE")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}
