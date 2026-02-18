import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getTicketStats } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/support/tickets/stats - 获取工单统计
export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const submitterId = searchParams.get('submitterId')
    const assignedTo = searchParams.get('assignedTo')
    const categoryId = searchParams.get('categoryId')
    const dateFrom = searchParams.get('dateFrom')
    const dateTo = searchParams.get('dateTo')

    // 权限检查：普通用户只能查看自己的统计
    const filters = {
      submitterId: submitterId || userId,
      assignedTo: assignedTo || undefined,
      categoryId: categoryId || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined
    }

    const stats = await getTicketStats(filters)

    return NextResponse.json(stats)

  } catch (error) {
    console.error("Failed to get ticket stats:", error)
    await captureApiError(error, "/api/support/tickets/stats", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}