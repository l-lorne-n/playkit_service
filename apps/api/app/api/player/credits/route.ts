import { type NextRequest, NextResponse } from "next/server"
import { getUserCredits } from "@/lib/database"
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
        console.error("[SERVER] Invalid Bearer token")
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
      }
      userId = verification.userId
    } else {
      // 没有Bearer Token，尝试Clerk会话鉴权
      const user = await currentUser()
      if (!user) {
        console.error("[SERVER] No authentication provided")
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
      }
      userId = user.id
    }

    console.log("[SERVER] Getting credits for player:", userId)

    const userCredits = await getUserCredits(userId)
    console.log("[SERVER] Raw userCredits from database:", userCredits)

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

    console.log("[SERVER] Sending player credits response:", response)
    return NextResponse.json(response)
  } catch (error) {
    console.error("[SERVER] Failed to get player credits:", error)
    console.error("[SERVER] Error stack:", error instanceof Error ? error.stack : "No stack trace")
    await captureApiError(error, "/api/player/credits", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_GET_PLAYER_CREDITS), code: ERROR_CODES.FAILED_TO_GET_PLAYER_CREDITS }, { status: 500 })
  }
}
