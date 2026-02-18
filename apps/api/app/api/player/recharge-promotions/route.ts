import { type NextRequest, NextResponse } from "next/server"
import { getAvailablePlayerPromotions, getActivePlayerPromotions } from "@playkit/db/operations/player-billing"
import { verifyBearerToken } from "@/lib/auth/token-middleware"
import { currentUser } from "@clerk/nextjs/server"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    let userId: string

    // 先尝试使用Bearer Token（支持playerToken和JWT）
    const authHeader = request.headers.get("authorization")
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const verification = await verifyBearerToken(request)
      if (!verification.success || !verification.userId) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
      }
      userId = verification.userId
    } else {
      // 没有Bearer Token，尝试Clerk会话鉴权
      const user = await currentUser()
      if (!user) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
      }
      userId = user.id
    }

    const url = new URL(request.url)
    const amount = Number.parseFloat(url.searchParams.get("amount") || "0")

    let promotions
    if (amount > 0) {
      // 如果提供了金额，返回该用户针对该金额可用的优惠
      promotions = await getAvailablePlayerPromotions(userId, amount)
    } else {
      // 否则返回所有激活的玩家优惠活动
      promotions = await getActivePlayerPromotions()
    }

    return NextResponse.json({
      promotions,
      amount: amount > 0 ? amount : undefined,
    })
  } catch (error) {
    console.error("Failed to fetch player promotions:", error)
    await captureApiError(error, "/api/player/recharge-promotions", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_FETCH_PROMOTIONS), code: ERROR_CODES.FAILED_TO_FETCH_PROMOTIONS }, { status: 500 })
  }
}
