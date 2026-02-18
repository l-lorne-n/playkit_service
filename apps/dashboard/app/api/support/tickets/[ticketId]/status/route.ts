import { NextRequest, NextResponse } from "next/server"
import { auth, createClerkClient } from "@clerk/nextjs/server"
import { updateTicketStatus, getTicketById, createTicketReply } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY
})

// PATCH /api/support/tickets/[ticketId]/status - 更新工单状态
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ ticketId: string }> }
) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const { ticketId } = await params
    const body = await request.json()
    const { status, reason } = body

    const validStatuses = ['open', 'pending', 'in_progress', 'resolved', 'closed', 'expired']
    if (!status || !validStatuses.includes(status)) {
      return NextResponse.json(
        { error: "Invalid status" },
        { status: 400 }
      )
    }

    // 检查工单是否存在
    const ticket = await getTicketById(ticketId)
    if (!ticket) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.TICKET_NOT_FOUND), code: ERROR_CODES.TICKET_NOT_FOUND }, { status: 404 })
    }

    // 权限检查：用户只能更新自己提交的工单状态
    // TODO: 添加管理员和负责人权限检查
    if (ticket.submitter_id !== userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.ACCESS_DENIED), code: ERROR_CODES.ACCESS_DENIED }, { status: 403 })
    }

    // 检查状态转换是否有效
    const currentStatus = ticket.status
    if (currentStatus === status) {
      return NextResponse.json(
        { error: "Status is already " + status },
        { status: 400 }
      )
    }

    // 更新工单状态
    await updateTicketStatus(ticketId, status as any, userId)

    // 创建状态变更系统回复
    const user = await clerkClient.users.getUser(userId)
    
    const statusMessages = {
      open: "重新打开了工单",
      pending: "工单状态更新为等待回复",
      in_progress: "工单状态更新为处理中",
      resolved: "标记工单为已解决",
      closed: "关闭了工单",
      expired: "工单已过期"
    }

    const statusMessage = statusMessages[status as keyof typeof statusMessages] || "更新了工单状态"
    const replyContent = reason 
      ? `${statusMessage}\n\n原因: ${reason}`
      : statusMessage

    await createTicketReply({
      ticketId,
      content: replyContent,
      authorId: userId,
      authorEmail: user.emailAddresses[0]?.emailAddress || '',
      authorName: user.fullName || user.firstName || '',
      authorRole: 'submitter',
      replyType: 'status_change'
    })

    return NextResponse.json({
      success: true,
      message: "状态更新成功"
    })

  } catch (error) {
    console.error("Failed to update ticket status:", error)
    await captureApiError(error, "/api/support/tickets/[ticketId]/status", "PATCH")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.FAILED_TO_UPDATE_TICKET), code: ERROR_CODES.FAILED_TO_UPDATE_TICKET },
      { status: 500 }
    )
  }
}