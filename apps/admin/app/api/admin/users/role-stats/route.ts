import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { getRoleCacheStats } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    await requireRole(["administrator", "super_admin", "creator"])

    const stats = await getRoleCacheStats()

    return NextResponse.json(stats)
  } catch (error) {
    console.error("[SERVER] Failed to fetch role stats:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/users/role-stats", "GET")
    return NextResponse.json({ error: "获取角色统计失败" }, { status: 500 })
  }
}