/**
 * 统一钱包管理 API - 获取用户交易记录
 */

import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getTransactions } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

/**
 * GET /api/admin/wallet/[userId]/transactions
 * 获取用户交易记录
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { userId } = await params

    if (!userId) {
      return NextResponse.json(
        { error: "用户ID是必需的", code: ERROR_CODES.USER_ID_REQUIRED },
        { status: 400 }
      )
    }

    const { searchParams } = new URL(request.url)
    const type = searchParams.get("type") as "recharge" | "consumption" | "adjustment" | "gift" | "daily_bonus" | null
    const limit = parseInt(searchParams.get("limit") || "20")
    const offset = parseInt(searchParams.get("offset") || "0")

    // 获取交易记录
    const transactions = await getTransactions(userId, {
      type: type || undefined,
      limit,
      offset,
    })

    // 格式化交易记录
    const formattedTransactions = transactions.map(tx => ({
      id: tx.id,
      type: tx.transaction_type,
      amountUsd: tx.amount_usd,
      balanceBeforeUsd: tx.balance_before_usd,
      balanceAfterUsd: tx.balance_after_usd,
      description: tx.description,
      modelName: tx.model_name,
      provider: tx.provider,
      gameId: tx.game_id,
      paymentMethod: tx.payment_method,
      createdAt: tx.created_at,
    }))

    return NextResponse.json({
      transactions: formattedTransactions,
      pagination: {
        limit,
        offset,
        hasMore: transactions.length === limit,
      },
    })
  } catch (error) {
    console.error("[API] Error fetching transactions:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/wallet/[userId]/transactions", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

