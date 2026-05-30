import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getAdminStats } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    // 使用服务器端权限检查
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    console.log(`[SERVER] Admin ${userId} (${userRole}) requesting stats`)

    const searchParams = request.nextUrl.searchParams
    const type = searchParams.get("type")

    switch (type) {
      case "overview":
        const stats = await getAdminStats(userRole)
        return NextResponse.json(stats)

      default:
        const overviewStats = await getAdminStats(userRole)
        return NextResponse.json(overviewStats)
    }
  } catch (error) {
    console.error("Error fetching admin stats:", error)
    await captureApiError(error, "/api/admin/stats", "GET")
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
