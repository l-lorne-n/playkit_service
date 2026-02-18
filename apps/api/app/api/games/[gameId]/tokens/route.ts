import { type NextRequest, NextResponse } from "next/server"
import {
  getDeveloperTokensByGameAndUser,
  getGameTokens,
  createDeveloperToken,
  regenerateToken,
  updateTokenName,
  deleteToken,
} from "@playkit/db"
import { requireRole } from "@playkit/auth/server"
import { requireTokenAccess } from "@/utils/game-permissions"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { getOwnerContext } from "@/utils/owner"
import { isOrgAdmin } from "@/utils/org-permissions"

export async function GET(request: NextRequest, { params }: { params: Promise<{ gameId: string }> }) {
  try {
    const { userId, userRole } = await requireRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { gameId } = await params

    // Get owner context for organization support
    const { ownerId, orgRole } = await getOwnerContext()

    // 使用统一的Token访问权限检查
    const { result, game, canAccessAllTokens } = await requireTokenAccess(gameId, ownerId, userRole, 'read')

    if (!result.allowed) {
      return NextResponse.json(
        { error: result.errorMessage, code: result.errorCode },
        { status: result.statusCode || 500 }
      )
    }

    // 获取tokens的逻辑:
    // 1. 平台管理员访问他人游戏时 - 获取所有tokens
    // 2. 组织管理员 - 获取游戏的所有tokens
    // 3. 组织成员 - 只获取自己创建的tokens
    // 4. 个人工作区 - 获取自己的tokens
    let tokens
    if (canAccessAllTokens || isOrgAdmin(orgRole)) {
      // Platform admin or org admin can see all tokens for this game
      tokens = await getGameTokens(gameId)
      // Filter to only developer tokens
      tokens = tokens.filter(t => t.token_type === 'developer' && t.is_active)
    } else {
      // Org member or personal workspace - only see own tokens
      tokens = await getDeveloperTokensByGameAndUser(gameId, userId)
    }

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
    const { userId, userRole } = await requireRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { gameId } = await params
    const { name, maxBudget } = await request.json()

    // Get owner context for organization support
    const { ownerId } = await getOwnerContext()

    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.TOKEN_NAME_REQUIRED), code: ERROR_CODES.TOKEN_NAME_REQUIRED }, { status: 400 })
    }

    // Validate maxBudget if provided (must be a positive number)
    let initialBalanceUsd: number | undefined
    if (maxBudget !== undefined && maxBudget !== null && maxBudget !== '') {
      const budgetValue = parseFloat(maxBudget)
      if (isNaN(budgetValue) || budgetValue <= 0) {
        return NextResponse.json(
          { error: "Invalid budget value. Must be a positive number.", code: ERROR_CODES.INVALID_ACTION },
          { status: 400 }
        )
      }
      initialBalanceUsd = budgetValue
    }

    // 使用统一的Token访问权限检查（写入权限）
    const { result } = await requireTokenAccess(gameId, ownerId, userRole, 'write')

    if (!result.allowed) {
      return NextResponse.json(
        { error: result.errorMessage, code: result.errorCode },
        { status: result.statusCode || 500 }
      )
    }

    // Check token limit (max 5 per user per game)
    const existingTokens = await getDeveloperTokensByGameAndUser(gameId, userId)
    if (existingTokens.length >= 5) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.TOKEN_LIMIT_REACHED), code: ERROR_CODES.TOKEN_LIMIT_REACHED },
        { status: 400 },
      )
    }

    // Create token with userId as the creator (for audit)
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
    const { userId, userRole } = await requireRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { gameId } = await params
    const { tokenId, action, name, balance } = await request.json()

    // Get owner context for organization support
    const { ownerId, orgRole } = await getOwnerContext()

    if (!tokenId || !action) {
      return NextResponse.json(
        { error: "Token ID and action are required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 },
      )
    }

    // 使用统一的Token访问权限检查（写入权限）
    const { result } = await requireTokenAccess(gameId, ownerId, userRole, 'write')

    if (!result.allowed) {
      return NextResponse.json(
        { error: result.errorMessage, code: result.errorCode },
        { status: result.statusCode || 500 }
      )
    }

    // For org context, determine which user ID to use for token operations
    // Org admin can modify any token, org member can only modify their own
    // Note: The underlying functions check user_uuid, so org admin needs special handling
    // For now, we pass userId and the database functions will verify ownership

    if (action === "rename") {
      if (!name || typeof name !== "string" || name.trim().length === 0) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.TOKEN_NAME_REQUIRED), code: ERROR_CODES.TOKEN_NAME_REQUIRED }, { status: 400 })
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
          { status: 400 }
        )
      }

      // Import and use setTokenBalance function
      const { setTokenBalance } = await import("@playkit/db")
      await setTokenBalance(tokenId, balanceValue)

      return NextResponse.json({ success: true, balance: balanceValue })
    } else if (action === "setUnlimited") {
      const { setTokenBalance } = await import("@playkit/db")
      await setTokenBalance(tokenId, null)

      return NextResponse.json({ success: true, balance: null })
    } else {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_ACTION), code: ERROR_CODES.INVALID_ACTION }, { status: 400 })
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
    const { userId, userRole } = await requireRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { gameId } = await params
    const { tokenId } = await request.json()

    // Get owner context for organization support
    const { ownerId } = await getOwnerContext()

    if (!tokenId) {
      return NextResponse.json({ error: "Token ID is required", code: ERROR_CODES.MISSING_PARAMS }, { status: 400 })
    }

    // 使用统一的Token访问权限检查（写入权限）
    const { result } = await requireTokenAccess(gameId, ownerId, userRole, 'write')

    if (!result.allowed) {
      return NextResponse.json(
        { error: result.errorMessage, code: result.errorCode },
        { status: result.statusCode || 500 }
      )
    }

    // Delete token - userId is used to verify ownership at the database level
    await deleteToken(tokenId, userId)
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
