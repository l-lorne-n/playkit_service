import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { getInvitationHistory } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    const { userId: adminUserId } = await requireRole(["administrator", "super_admin", "creator"])
    
    const { searchParams } = new URL(request.url)
    const limit = parseInt(searchParams.get("limit") || "50")
    
    console.log(`[SERVER] Admin ${adminUserId} requesting invitation history`)

    const history = await getInvitationHistory(limit)
    
    console.log(`[SERVER] Found ${history.length} invitation history records`)

    return NextResponse.json({
      success: true,
      history
    })
  } catch (error) {
    console.error("[SERVER] Failed to fetch invitation history:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/invitations/history", "GET")
    return NextResponse.json({ error: "获取邀请历史失败" }, { status: 500 })
  }
}