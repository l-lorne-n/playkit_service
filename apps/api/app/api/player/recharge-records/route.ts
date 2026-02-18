import { type NextRequest, NextResponse } from "next/server"
import { getPlayerRechargeRecordsWithPromotion } from "@playkit/db/operations/player-billing"
import { verifyPlayerToken } from "@/lib/auth/token-middleware"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    // 使用playerToken鉴权
    const verification = await verifyPlayerToken(request)
    if (!verification.success || !verification.userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const userId = verification.userId

    const url = new URL(request.url)
    const limit = Math.min(Number.parseInt(url.searchParams.get("limit") || "20"), 100)
    const offset = Math.max(Number.parseInt(url.searchParams.get("offset") || "0"), 0)

    const records = await getPlayerRechargeRecordsWithPromotion(userId, limit, offset)

    return NextResponse.json({
      records,
      pagination: {
        limit,
        offset,
        hasMore: records.length === limit,
      },
    })
  } catch (error) {
    console.error("Failed to fetch player recharge records:", error)
    await captureApiError(error, "/api/player/recharge-records", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_FETCH_RECHARGE_RECORDS), code: ERROR_CODES.FAILED_TO_FETCH_RECHARGE_RECORDS }, { status: 500 })
  }
}
