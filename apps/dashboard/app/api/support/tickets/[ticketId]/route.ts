import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getTicketById } from "@playkit/db"
import { hasMinimumRole } from "@/utils/roles"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/support/tickets/[ticketId] - 获取工单详情
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ ticketId: string }> }
) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const { ticketId } = await params
    const ticket = await getTicketById(ticketId)

    if (!ticket) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.TICKET_NOT_FOUND), code: ERROR_CODES.TICKET_NOT_FOUND }, { status: 404 })
    }

    // 权限检查：用户只能查看自己提交的工单，管理员可以查看所有工单
    const isAdmin = await hasMinimumRole('administrator')
    if (ticket.submitter_id !== userId && !isAdmin) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.ACCESS_DENIED), code: ERROR_CODES.ACCESS_DENIED }, { status: 403 })
    }

    return NextResponse.json({ ticket })

  } catch (error) {
    console.error("Failed to get ticket:", error)
    await captureApiError(error, "/api/support/tickets/[ticketId]", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}