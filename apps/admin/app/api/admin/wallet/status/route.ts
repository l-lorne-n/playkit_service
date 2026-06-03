/**
 * 统一钱包管理 API - 更新钱包状态
 * 
 * 替代旧的:
 * - /api/admin/developer-account/status
 */

import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { setWalletActive, ensureWallet, createAdminAction } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

interface StatusRequest {
  userId: string
  isActive: boolean
}

/**
 * POST /api/admin/wallet/status
 * 激活或暂停用户钱包
 */
export async function POST(request: NextRequest) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const body: StatusRequest = await request.json()
    const { userId, isActive } = body

    if (!userId || typeof isActive !== "boolean") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.MISSING_PARAMS), code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    // 确保钱包存在
    await ensureWallet(userId)

    // 更新钱包状态
    const updatedWallet = await setWalletActive(userId, isActive)

    console.log(`[WALLET] Admin ${adminUserId} ${isActive ? "activated" : "suspended"} wallet for user ${userId}`)

    await createAdminAction(adminUserId, "user_wallet_status", "user", userId, {
      actorRole: adminRole,
      isActive,
    })

    return NextResponse.json({
      success: true,
      message: `钱包已${isActive ? "激活" : "暂停"}`,
      wallet: {
        userId: updatedWallet.user_id,
        balanceUsd: updatedWallet.balance_usd,
        isActive: updatedWallet.is_active,
      },
    })
  } catch (error) {
    console.error("[API] Error updating wallet status:", error)

    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED },
        { status: 401 }
      )
    }

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.MAINTAINER_REQUIRED), code: ERROR_CODES.MAINTAINER_REQUIRED },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/wallet/status", "POST")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

