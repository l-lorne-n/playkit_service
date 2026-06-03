/**
 * 统一钱包管理 API - 调整用户钱包余额
 * 
 * 替代旧的:
 * - /api/admin/users/credits (操作积分)
 * - /api/admin/developer-account/balance (操作开发者余额)
 * 
 * 现在所有用户使用统一的 USD 钱包
 */

import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { adjustBalance, ensureWallet, getWallet, createAdminAction } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

interface AdjustRequest {
  userId: string
  amount: number
  operation: "add" | "subtract"
  reason?: string
}

/**
 * POST /api/admin/wallet/adjust
 * 调整用户钱包余额（充值或扣减）
 */
export async function POST(request: NextRequest) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const body: AdjustRequest = await request.json()
    const { userId, amount, operation, reason } = body

    // 验证参数
    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.USER_ID_REQUIRED), code: ERROR_CODES.USER_ID_REQUIRED },
        { status: 400 }
      )
    }

    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      return NextResponse.json(
        { error: "金额必须为正数", code: ERROR_CODES.AMOUNT_MUST_BE_POSITIVE },
        { status: 400 }
      )
    }

    if (!operation || !["add", "subtract"].includes(operation)) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.INVALID_OPERATION_TYPE), code: ERROR_CODES.INVALID_OPERATION_TYPE },
        { status: 400 }
      )
    }

    // 确保钱包存在
    await ensureWallet(userId)

    // 获取当前余额
    const walletBefore = await getWallet(userId)
    const balanceBefore = walletBefore?.balance_usd ?? 0

    // 计算调整金额（减法时为负数）
    const adjustmentAmount = operation === "add" ? Number(amount) : -Number(amount)
    const adjustmentReason = reason || (operation === "add"
      ? `管理员充值 - 操作人: ${adminUserId}`
      : `管理员扣减 - 操作人: ${adminUserId}`)

    // 使用 adjustBalance 进行余额调整
    const updatedWallet = await adjustBalance(userId, adjustmentAmount, adjustmentReason, adminUserId)

    console.log(`[WALLET] Admin ${adminUserId} ${operation}ed $${amount} for user ${userId}. Balance: $${balanceBefore} -> $${updatedWallet.balance_usd}`)

    await createAdminAction(adminUserId, "user_wallet_adjust", "user", userId, {
      actorRole: adminRole,
      operation,
      amount: Number(amount),
      reason: reason ?? null,
      balanceBefore,
      balanceAfter: updatedWallet.balance_usd,
    })

    return NextResponse.json({
      success: true,
      message: `余额${operation === "add" ? "充值" : "扣减"}成功`,
      wallet: {
        userId: updatedWallet.user_id,
        balanceUsd: updatedWallet.balance_usd,
        totalRechargedUsd: updatedWallet.total_recharged_usd,
        totalConsumedUsd: updatedWallet.total_consumed_usd,
        isActive: updatedWallet.is_active,
      },
      adjustment: {
        amount: Number(amount),
        operation,
        balanceBefore,
        balanceAfter: updatedWallet.balance_usd,
      },
    })
  } catch (error) {
    console.error("[API] Error adjusting wallet balance:", error)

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

    if (error instanceof Error && error.message === "Adjustment would result in negative balance") {
      return NextResponse.json(
        { error: "扣减金额超过当前余额", code: ERROR_CODES.INSUFFICIENT_CREDITS },
        { status: 400 }
      )
    }

    await captureApiError(error, "/api/admin/wallet/adjust", "POST")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

