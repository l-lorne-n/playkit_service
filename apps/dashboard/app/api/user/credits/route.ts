import { type NextRequest, NextResponse } from "next/server"
import { currentUser } from "@clerk/nextjs/server"
import { getUserCredits } from "@/lib/database"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    const user = await currentUser()
    if (!user) {
      console.error("[SERVER] Unauthorized access to user credits")
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    console.log("[SERVER] Getting credits for user:", user.id)

    const userCredits = await getUserCredits(user.id)
    console.log("[SERVER] Raw userCredits from database:", userCredits)
    console.log("[SERVER] userCredits.last_refresh_date type:", typeof userCredits.last_refresh_date)
    console.log("[SERVER] userCredits.last_refresh_date value:", userCredits.last_refresh_date)

    // 确保 last_refresh_date 是字符串格式
    let lastRefreshDate: string | null = userCredits.last_refresh_date
    if (lastRefreshDate && typeof lastRefreshDate !== "string") {
      console.log("[SERVER] Converting last_refresh_date to string")
      // 如果是 Date 对象，转换为字符串
      const dateValue = lastRefreshDate as unknown
      if (dateValue instanceof Date) {
        lastRefreshDate = dateValue.toISOString().split("T")[0]
      } else {
        lastRefreshDate = String(lastRefreshDate)
      }
    }

    const response = {
      credits: Number(userCredits.credits),
      lastRefreshDate: lastRefreshDate,
    }

    console.log("[SERVER] Sending credits response:", response)
    return NextResponse.json(response)
  } catch (error) {
    console.error("[SERVER] Failed to get user credits:", error)
    console.error("[SERVER] Error stack:", error instanceof Error ? error.stack : "No stack trace")
    await captureApiError(error, "/api/user/credits", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_GET_USER_CREDITS), code: ERROR_CODES.FAILED_TO_GET_USER_CREDITS }, { status: 500 })
  }
}
