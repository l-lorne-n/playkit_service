/**
 * @deprecated 此 API 已废弃，请使用 /api/admin/wallet/adjust
 * 
 * 保留此文件以保持向后兼容，所有请求将被转发到新的统一钱包 API
 * 计划在下个主版本中删除
 */

import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { adjustBalance, ensureWallet, createAdminAction } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function POST(request: NextRequest) {
  // 记录废弃警告
  console.warn("[DEPRECATED] /api/admin/developer-account/balance is deprecated. Use /api/admin/wallet/adjust instead.")

  try {
    const { userId: currentUserId } = await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { userId, amount, operation } = await request.json()

    if (!userId || !amount || !operation) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.MISSING_PARAMS), code: ERROR_CODES.MISSING_PARAMS }, { status: 400 })
    }

    if (amount <= 0) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.AMOUNT_MUST_BE_POSITIVE), code: ERROR_CODES.AMOUNT_MUST_BE_POSITIVE }, { status: 400 })
    }

    if (!['add', 'subtract'].includes(operation)) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_OPERATION_TYPE), code: ERROR_CODES.INVALID_OPERATION_TYPE }, { status: 400 })
    }

    // 确保钱包存在
    await ensureWallet(userId)

    // 计算调整金额（减法时为负数）
    const adjustmentAmount = operation === 'add' ? amount : -amount
    const reason = operation === 'add'
      ? `[LEGACY] 管理员充值 - 操作人: ${currentUserId}`
      : `[LEGACY] 管理员扣减 - 操作人: ${currentUserId}`

    // 使用 adjustBalance 进行余额调整
    const updatedWallet = await adjustBalance(userId, adjustmentAmount, reason, currentUserId)

    await createAdminAction(currentUserId, "user_wallet_adjust", "user", userId, {
      legacy: "/api/admin/developer-account/balance",
      operation,
      amount,
      balanceAfter: updatedWallet.balance_usd,
    })

    return NextResponse.json({
      success: true,
      message: `余额${operation === 'add' ? '充值' : '扣减'}成功`,
      amount,
      operation,
      // 添加废弃警告
      _deprecated: "This API is deprecated. Please use /api/admin/wallet/adjust instead."
    }, { status: 200 })

  } catch (error) {
    console.error("Error updating developer account balance:", error)

    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.MAINTAINER_REQUIRED), code: ERROR_CODES.MAINTAINER_REQUIRED }, { status: 403 })
    }

    if (error instanceof Error && error.message === "Adjustment would result in negative balance") {
      return NextResponse.json(
        { error: "扣减金额超过当前余额", code: ERROR_CODES.INSUFFICIENT_CREDITS },
        { status: 400 }
      )
    }

    await captureApiError(error, '/api/admin/developer-account/balance', 'POST')
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
