import { type NextRequest, NextResponse } from "next/server"
import { verifyBearerToken, createAuthErrorResponse } from "@/lib/auth/token-middleware"
import { refreshDailyCredits, DAILY_GIFT_USD, DAILY_GIFT_THRESHOLD } from "@/lib/database"
import { createCorsResponse, handleCorsOptions, addCorsHeaders } from "@/lib/cors"
import { captureApiError } from "@playkit/common/sentry"

// Handle preflight OPTIONS request
export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

export async function POST(request: NextRequest) {
  try {
    // 使用统一的认证中间件 (支持JWT和Player Token)
    const authResult = await verifyBearerToken(request)

    if (!authResult.success) {
      const errorResponse = createAuthErrorResponse(authResult)
      return addCorsHeaders(errorResponse, request)
    }

    const userId = authResult.userId!

    // 尝试刷新每日积分（返回值已包含 balanceBefore/balanceAfter）
    const result = await refreshDailyCredits(userId)

    return createCorsResponse({
      success: true,
      refreshed: result.refreshed,
      message: result.message,
      balanceBefore: result.balanceBefore,
      balanceAfter: result.balanceAfter,
      amountAdded: result.refreshed ? DAILY_GIFT_USD : 0,
      dailyGiftThreshold: DAILY_GIFT_THRESHOLD,
      dailyGiftAmount: DAILY_GIFT_USD,
    }, {}, request)
  } catch (error) {
    console.error("Error refreshing daily credits:", error)
    await captureApiError(error, "/api/external/refresh-daily-credits", "POST")
    return createCorsResponse({ error: "Server error" }, { status: 500 }, request)
  }
}
