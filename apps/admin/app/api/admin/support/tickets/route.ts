import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getTickets } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/admin/support/tickets - 管理员获取所有工单
export async function GET(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    console.log("[ADMIN] Support tickets request from:", userId, "role:", userRole)

    const { searchParams } = new URL(request.url)
    const status = searchParams.getAll('status')
    const categoryId = searchParams.get('categoryId')
    const submitterId = searchParams.get('submitterId')
    const assignedTo = searchParams.get('assignedTo')
    const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : 100
    const offset = searchParams.get('offset') ? parseInt(searchParams.get('offset')!) : 0

    // 管理员可以查看所有工单
    const filters = {
      status: status.length > 0 ? status : undefined,
      categoryId: categoryId || undefined,
      submitterId: submitterId || undefined,
      assignedTo: assignedTo || undefined,
      limit,
      offset
    }

    const tickets = await getTickets(filters)

    return NextResponse.json({
      tickets,
      pagination: {
        limit,
        offset,
        hasMore: tickets.length === limit
      }
    })

  } catch (error) {
    console.error("[ADMIN] Failed to get tickets:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/support/tickets", "GET")
    return NextResponse.json(
      { error: "Failed to get tickets" },
      { status: 500 }
    )
  }
}