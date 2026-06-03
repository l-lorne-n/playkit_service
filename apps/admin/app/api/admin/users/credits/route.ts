/**
 * @deprecated 此 API 已废弃，请使用 /api/admin/wallet/adjust
 * 
 * 保留此文件以保持向后兼容，所有请求将被转发到新的统一钱包 API
 * 计划在下个主版本中删除
 */

import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { adjustBalance, ensureWallet, getWallet, createAdminAction } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// 修改用户积分 -> 转发到统一钱包
export async function POST(request: NextRequest) {
  // 记录废弃警告
  console.warn("[DEPRECATED] /api/admin/users/credits is deprecated. Use /api/admin/wallet/adjust instead.")

  try {
    const { userId: adminUserId } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { userId, amount, operation } = await request.json()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.USER_ID_REQUIRED), code: ERROR_CODES.USER_ID_REQUIRED }, { status: 400 })
    }

    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_CREDITS_AMOUNT), code: ERROR_CODES.INVALID_CREDITS_AMOUNT }, { status: 400 })
    }

    if (!operation || !["add", "subtract"].includes(operation)) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_OPERATION_TYPE), code: ERROR_CODES.INVALID_OPERATION_TYPE }, { status: 400 })
    }

    // 使用新的统一钱包系统
    await ensureWallet(userId)
    
    const walletBefore = await getWallet(userId)
    const previousBalance = walletBefore?.balance_usd ?? 0
    
    const adjustmentAmount = operation === "add" ? Number(amount) : -Number(amount)
    const reason = operation === "add"
      ? `[LEGACY] 管理员增加积分 - 操作人: ${adminUserId}`
      : `[LEGACY] 管理员减少积分 - 操作人: ${adminUserId}`

    const updatedWallet = await adjustBalance(userId, adjustmentAmount, reason, adminUserId)

    await createAdminAction(adminUserId, "user_wallet_adjust", "user", userId, {
      legacy: "/api/admin/users/credits",
      operation,
      amount: Number(amount),
      balanceBefore: previousBalance,
      balanceAfter: updatedWallet.balance_usd,
    })

    console.log(`[LEGACY] User ${userId} balance updated: $${previousBalance} -> $${updatedWallet.balance_usd}`)

    return NextResponse.json({ 
      success: true,
      message: `余额已${operation === "add" ? "增加" : "减少"} $${amount}`,
      previousCredits: previousBalance,
      newCredits: updatedWallet.balance_usd,
      // 添加废弃警告
      _deprecated: "This API is deprecated. Please use /api/admin/wallet/adjust instead."
    })
  } catch (error) {
    console.error("[SERVER] Failed to update user credits:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED }, { status: 403 })
    }
    if (error instanceof Error && error.message === "Adjustment would result in negative balance") {
      return NextResponse.json({ error: "扣减金额超过当前余额", code: ERROR_CODES.INSUFFICIENT_CREDITS }, { status: 400 })
    }
    await captureApiError(error, "/api/admin/users/credits", "POST")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_MODIFY_CREDITS), code: ERROR_CODES.FAILED_TO_MODIFY_CREDITS }, { status: 500 })
  }
}

// 获取用户积分 -> 转发到统一钱包
export async function GET(request: NextRequest) {
  // 记录废弃警告
  console.warn("[DEPRECATED] /api/admin/users/credits is deprecated. Use /api/admin/wallet/[userId] instead.")

  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const userId = searchParams.get("userId")

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.USER_ID_REQUIRED), code: ERROR_CODES.USER_ID_REQUIRED }, { status: 400 })
    }

    // 使用新的统一钱包系统
    const wallet = await ensureWallet(userId)

    return NextResponse.json({
      userId: userId,
      credits: wallet.balance_usd,
      // 添加废弃警告
      _deprecated: "This API is deprecated. Please use /api/admin/wallet/[userId] instead."
    })
  } catch (error) {
    console.error("[SERVER] Failed to get user credits:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/users/credits", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_FETCH_CREDITS), code: ERROR_CODES.FAILED_TO_FETCH_CREDITS }, { status: 500 })
  }
}
