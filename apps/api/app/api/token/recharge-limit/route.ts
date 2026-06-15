/**
 * POST /api/token/recharge-limit
 *
 * 增加当前 token 的消费限额（available_balance_usd）。
 * 仅提高上限，不从钱包预扣。实际消费仍在 AI 调用时从钱包扣除。
 * 会验证钱包余额是否 > 0，防止空钱包用户无限提高限额。
 *
 * Headers: Authorization: Bearer <token>
 * Body: { amount: number }  // 增加的限额金额 (USD)
 * Response: { success: true, newTokenBalance: number }
 */

import { type NextRequest } from "next/server"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"
import { verifyBearerToken, createAuthErrorResponse } from "@/lib/auth/token-middleware"
import { rechargeTokenBalance, getTokenBalance, getTokenOwnerId, getWallet } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

export async function POST(request: NextRequest) {
  try {
    // 1. Authenticate via Bearer token
    const authResult = await verifyBearerToken(request)
    if (!authResult.success) {
      return createAuthErrorResponse(authResult, 401)
    }

    const token = authResult.token
    if (!token?.id) {
      return createCorsResponse(
        { error: { code: "AUTH_INVALID_TOKEN", message: "Invalid token" } },
        { status: 401 }
      )
    }

    // 2. Parse and validate request body
    const body = await request.json()
    const { amount } = body

    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
      return createCorsResponse(
        { error: { code: "INVALID_AMOUNT", message: "Amount must be a positive number.金额必须为正数。" } },
        { status: 400 }
      )
    }

    if (amount > 1000) {
      return createCorsResponse(
        { error: { code: "INVALID_AMOUNT", message: "Amount exceeds maximum allowed ($1000).金额超过最大允许值（$1000）。" } },
        { status: 400 }
      )
    }

    // 3. Verify wallet has positive balance (prevent unlimited limit recharge with empty wallet)
    const walletUserId = getTokenOwnerId(token)
    const wallet = await getWallet(walletUserId)
    if (!wallet || wallet.balance_usd <= 0) {
      return createCorsResponse(
        { error: { code: "PLAYER_INSUFFICIENT_CREDIT", message: "Wallet balance is insufficient. Please recharge your wallet first.钱包余额不足，请先充值钱包。" } },
        { status: 402 }
      )
    }

    // 4. Recharge token balance (existing utility)
    await rechargeTokenBalance(token.id, amount)

    // 5. Get updated balance
    const newBalance = await getTokenBalance(token.id)

    console.log(`[TOKEN-RECHARGE] Recharged token ${token.id} by $${amount.toFixed(2)}, new balance: $${newBalance?.toFixed(2) ?? "unlimited"}`)

    return createCorsResponse({
      success: true,
      newTokenBalance: newBalance,
    })
  } catch (error) {
    console.error("[TOKEN-RECHARGE] Error:", error)
    await captureApiError(error, "/api/token/recharge-limit", "POST")
    return createCorsResponse(
      { error: { code: "INTERNAL_ERROR", message: "Internal server error.内部服务器错误。" } },
      { status: 500 }
    )
  }
}
