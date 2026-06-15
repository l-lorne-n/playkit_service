/**
 * Account-Level Developer Token API
 *
 * Manages developer tokens at the account level (game_id = null).
 * These tokens can access all games owned by the user/organization.
 *
 * GET    - List all developer tokens for the current owner
 * POST   - Create an account-level developer token (game_id = null)
 * PUT    - Rename / regenerate / set balance / set unlimited
 * DELETE - Delete a token
 */

import { type NextRequest, NextResponse } from "next/server"
import { looksLikeDeveloperToken } from "@/lib/utils/uuid-validator"
import {
  getDeveloperTokensByOwner,
  createDeveloperToken,
  regenerateTokenByOwner,
  updateTokenNameByOwner,
  deleteTokenByOwner,
  getTokenById,
} from "@playkit/db"
import { setTokenBalance } from "@playkit/db"
import { requirePlatformRole } from "@playkit/auth/server"
import { requireScope, type Scope } from "@playkit/auth/scopes"
import { getOwnerContext } from "@/utils/owner"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { authErrorResponse } from "@/utils/access"

function scopeDeniedResponse(message: string) {
  return NextResponse.json({ error: message, code: "FORBIDDEN" }, { status: 403 })
}

async function requireOwnerScope(userId: string, scope: Scope) {
  const { ownerId, orgRole } = await getOwnerContext()
  const denial = requireScope({ userId, orgRole }, scope)
  if (denial) return { ok: false as const, response: scopeDeniedResponse(denial.message) }
  return { ok: true as const, ownerId, orgRole }
}

async function assertOwnerToken(tokenId: string, ownerId: string) {
  const token = await getTokenById(tokenId)
  if (
    !token ||
    token.game_id !== null ||
    !looksLikeDeveloperToken(token.id) ||
    (token.owner_id ?? token.user_uuid) !== ownerId
  ) {
    return null
  }
  return token
}

export async function GET(request: NextRequest) {
  try {
    const { userId } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const ownerScope = await requireOwnerScope(userId, "token:read")
    if (!ownerScope.ok) return ownerScope.response
    const { ownerId } = ownerScope

    const tokens = await getDeveloperTokensByOwner(ownerId)
    return NextResponse.json(tokens)
  } catch (error) {
    console.error("[SERVER] Failed to fetch account tokens:", error)
    const authResp = authErrorResponse(error)
    if (authResp) return authResp
    await captureApiError(error, "/api/tokens", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const ownerScope = await requireOwnerScope(userId, "token:create")
    if (!ownerScope.ok) return ownerScope.response
    const { ownerId } = ownerScope
    const { name, maxBudget } = await request.json()

    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.TOKEN_NAME_REQUIRED), code: ERROR_CODES.TOKEN_NAME_REQUIRED },
        { status: 400 },
      )
    }

    // Validate maxBudget if provided
    let initialBalanceUsd: number | undefined
    if (maxBudget !== undefined && maxBudget !== null && maxBudget !== '') {
      const budgetValue = parseFloat(maxBudget)
      if (isNaN(budgetValue) || budgetValue <= 0) {
        return NextResponse.json(
          { error: "Invalid budget value. Must be a positive number.", code: ERROR_CODES.INVALID_ACTION },
          { status: 400 },
        )
      }
      initialBalanceUsd = budgetValue
    }

    // Check token limit (max 10 account-level tokens per owner)
    const existingTokens = await getDeveloperTokensByOwner(ownerId)
    const accountTokens = existingTokens.filter(t => t.game_id === null)
    if (accountTokens.length >= 10) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.TOKEN_LIMIT_REACHED), code: ERROR_CODES.TOKEN_LIMIT_REACHED },
        { status: 400 },
      )
    }

    // Create account-level token (game_id = null)
    const token = await createDeveloperToken(null, userId, name.trim(), undefined, ownerId, initialBalanceUsd)
    return NextResponse.json(token, { status: 201 })
  } catch (error) {
    console.error("[SERVER] Failed to create account token:", error)
    const authResp = authErrorResponse(error)
    if (authResp) return authResp
    await captureApiError(error, "/api/tokens", "POST")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { userId } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const ownerScope = await requireOwnerScope(userId, "token:revoke")
    if (!ownerScope.ok) return ownerScope.response
    const { ownerId } = ownerScope
    const { tokenId, action, name, balance } = await request.json()

    if (!tokenId || !action) {
      return NextResponse.json(
        { error: "Token ID and action are required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 },
      )
    }

    const existingToken = await assertOwnerToken(tokenId, ownerId)
    if (!existingToken) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.AUTH_INVALID_TOKEN), code: ERROR_CODES.AUTH_INVALID_TOKEN },
        { status: 404 },
      )
    }

    if (action === "rename") {
      if (!name || typeof name !== "string" || name.trim().length === 0) {
        return NextResponse.json(
          { error: getErrorMessage(ERROR_CODES.TOKEN_NAME_REQUIRED), code: ERROR_CODES.TOKEN_NAME_REQUIRED },
          { status: 400 },
        )
      }
      const token = await updateTokenNameByOwner(tokenId, name.trim(), ownerId)
      return NextResponse.json(token)
    } else if (action === "regenerate") {
      const token = await regenerateTokenByOwner(tokenId, ownerId)
      return NextResponse.json(token)
    } else if (action === "setBalance") {
      const balanceValue = parseFloat(balance)
      if (isNaN(balanceValue) || balanceValue < 0) {
        return NextResponse.json(
          { error: "Invalid balance value. Must be a non-negative number.", code: ERROR_CODES.INVALID_ACTION },
          { status: 400 },
        )
      }
      await setTokenBalance(tokenId, balanceValue)
      return NextResponse.json({ success: true, balance: balanceValue })
    } else if (action === "setUnlimited") {
      await setTokenBalance(tokenId, null)
      return NextResponse.json({ success: true, balance: null })
    } else {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.INVALID_ACTION), code: ERROR_CODES.INVALID_ACTION },
        { status: 400 },
      )
    }
  } catch (error) {
    console.error("[SERVER] Failed to update account token:", error)
    const authResp = authErrorResponse(error)
    if (authResp) return authResp
    await captureApiError(error, "/api/tokens", "PUT")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { userId } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const ownerScope = await requireOwnerScope(userId, "token:revoke")
    if (!ownerScope.ok) return ownerScope.response
    const { ownerId } = ownerScope
    const { tokenId } = await request.json()

    if (!tokenId) {
      return NextResponse.json(
        { error: "Token ID is required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 },
      )
    }

    const existingToken = await assertOwnerToken(tokenId, ownerId)
    if (!existingToken) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.AUTH_INVALID_TOKEN), code: ERROR_CODES.AUTH_INVALID_TOKEN },
        { status: 404 },
      )
    }

    await deleteTokenByOwner(tokenId, ownerId)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("[SERVER] Failed to delete account token:", error)
    const authResp = authErrorResponse(error)
    if (authResp) return authResp
    await captureApiError(error, "/api/tokens", "DELETE")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}
