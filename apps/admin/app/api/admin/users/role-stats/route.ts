import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getRoleStats } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const stats = await getRoleStats()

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