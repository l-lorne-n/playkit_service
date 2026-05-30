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
import {
  getDeveloperTokensByOwner,
  createDeveloperToken,
  regenerateToken,
  updateTokenName,
  deleteToken,
} from "@playkit/db"
import { setTokenBalance } from "@playkit/db"
import { requirePlatformRole } from "@playkit/auth/server"
import { getOwnerContext } from "@/utils/owner"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId } = await getOwnerContext()

    const tokens = await getDeveloperTokensByOwner(ownerId)
    return NextResponse.json(tokens)
  } catch (error) {
    console.error("[SERVER] Failed to fetch account tokens:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
        { status: 403 },
      )
    }
    await captureApiError(error, "/api/tokens", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId } = await getOwnerContext()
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
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
        { status: 403 },
      )
    }
    await captureApiError(error, "/api/tokens", "POST")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { userId } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { tokenId, action, name, balance } = await request.json()

    if (!tokenId || !action) {
      return NextResponse.json(
        { error: "Token ID and action are required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 },
      )
    }

    if (action === "rename") {
      if (!name || typeof name !== "string" || name.trim().length === 0) {
        return NextResponse.json(
          { error: getErrorMessage(ERROR_CODES.TOKEN_NAME_REQUIRED), code: ERROR_CODES.TOKEN_NAME_REQUIRED },
          { status: 400 },
        )
      }
      const token = await updateTokenName(tokenId, name.trim(), userId)
      return NextResponse.json(token)
    } else if (action === "regenerate") {
      const token = await regenerateToken(tokenId, userId)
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
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
        { status: 403 },
      )
    }
    await captureApiError(error, "/api/tokens", "PUT")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { userId } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { tokenId } = await request.json()

    if (!tokenId) {
      return NextResponse.json(
        { error: "Token ID is required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 },
      )
    }

    await deleteToken(tokenId, userId)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    console.error("[SERVER] Failed to delete account token:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
        { status: 403 },
      )
    }
    await captureApiError(error, "/api/tokens", "DELETE")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}
