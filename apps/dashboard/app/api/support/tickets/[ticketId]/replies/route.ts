import { NextRequest, NextResponse } from "next/server"
import { auth, createClerkClient } from "@clerk/nextjs/server"
import { createTicketReply, getTicketById } from "@playkit/db"
import { hasMinimumRole } from "@/utils/roles"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY
})

// POST /api/support/tickets/[ticketId]/replies - 创建工单回复
export async function POST(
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
    const { content, isInternal = false } = body

    if (!content?.trim()) {
      return NextResponse.json(
        { error: "Reply content is required" },
        { status: 400 }
      )
    }

    // 检查工单是否存在
    const ticket = await getTicketById(ticketId)
    if (!ticket) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.TICKET_NOT_FOUND), code: ERROR_CODES.TICKET_NOT_FOUND }, { status: 404 })
    }

    // 权限检查：用户只能回复自己提交的工单，管理员可以回复所有工单
    const isAdmin = await hasMinimumRole('administrator')
    const isSubmitter = ticket.submitter_id === userId
    if (!isSubmitter && !isAdmin) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.ACCESS_DENIED), code: ERROR_CODES.ACCESS_DENIED }, { status: 403 })
    }

    // 检查工单状态（管理员可以回复已关闭的工单）
    if (!isAdmin && (ticket.status === 'closed' || ticket.status === 'expired')) {
      return NextResponse.json(
        { error: "Cannot reply to closed or expired ticket" },
        { status: 400 }
      )
    }

    // 获取用户信息
    const user = await clerkClient.users.getUser(userId)

    // 确定回复者角色
    let authorRole: 'submitter' | 'maintainer' | 'system' = 'submitter'
    if (isAdmin && !isSubmitter) {
      authorRole = 'maintainer'
    } else if (isSubmitter) {
      authorRole = 'submitter'
    }

    const reply = await createTicketReply({
      ticketId,
      content: content.trim(),
      authorId: userId,
      authorEmail: user.emailAddresses[0]?.emailAddress || '',
      authorName: user.fullName || user.firstName || '',
      authorRole,
      isInternal
    })

    return NextResponse.json({
      success: true,
      reply,
      message: "回复提交成功"
    })

  } catch (error) {
    console.error("Failed to create reply:", error)
    await captureApiError(error, "/api/support/tickets/[ticketId]/replies", "POST")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}