import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getCreditTransactions } from "@/lib/database"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const url = new URL(request.url)
    const limit = Math.min(Number.parseInt(url.searchParams.get("limit") || "50"), 100)
    const offset = Math.max(Number.parseInt(url.searchParams.get("offset") || "0"), 0)

    const transactions = await getCreditTransactions(userId, limit, offset)

    return NextResponse.json({
      transactions,
      pagination: {
        limit,
        offset,
        hasMore: transactions.length === limit,
      },
    })
  } catch (error) {
    console.error("Failed to fetch credit transactions:", error)
    await captureApiError(error, "/api/user/credit-transactions", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_FETCH_CREDIT_TRANSACTIONS), code: ERROR_CODES.FAILED_TO_FETCH_CREDIT_TRANSACTIONS }, { status: 500 })
  }
}
