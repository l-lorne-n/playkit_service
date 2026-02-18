import { type NextRequest, NextResponse } from "next/server"
import { currentUser } from "@clerk/nextjs/server"
import { getAllGames } from "@/lib/database"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    const user = await currentUser()
    if (!user) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    // 获取所有游戏（players可以看到所有游戏）
    const { games } = await getAllGames({ page: 1, limit: 100, search: "" })

    return NextResponse.json({ games })
  } catch (error) {
    console.error("[SERVER] Failed to get games:", error)
    await captureApiError(error, "/api/player/games", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_FETCH_GAMES), code: ERROR_CODES.FAILED_TO_FETCH_GAMES }, { status: 500 })
  }
}
