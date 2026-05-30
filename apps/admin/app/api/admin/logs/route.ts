import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getLogs, getLogsCount } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const gameId = searchParams.get("gameId") || undefined
    const action = searchParams.get("action") || undefined
    const limit = Math.min(Number.parseInt(searchParams.get("limit") || "50"), 200)
    const page = Math.max(Number.parseInt(searchParams.get("page") || "1"), 1)
    const offset = (page - 1) * limit

    console.log(`[SERVER] Admin fetching logs - user: ${userId}, role: ${userRole}`)
    console.log(`[SERVER] Filters:`, { gameId, action, limit, page, offset })

    const [logs, totalCount] = await Promise.all([
      getLogs({
        gameId,
        action,
        limit,
        offset,
      }),
      getLogsCount({
        gameId,
        action,
      })
    ])

    console.log(`[SERVER] Found ${logs.length} logs out of ${totalCount} total`)

    return NextResponse.json({
      logs,
      total: totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit)
    })
  } catch (error) {
    console.error("[SERVER] Failed to fetch logs:", error)
    await captureApiError(error, "/api/admin/logs", "GET")
    return NextResponse.json({ error: "Failed to fetch logs" }, { status: 500 })
  }
}
