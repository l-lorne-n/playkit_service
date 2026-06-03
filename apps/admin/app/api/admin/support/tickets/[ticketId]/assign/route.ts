import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { assignTicket, getTicketById, createTicketReply, createAdminAction } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

// PATCH /api/admin/support/tickets/[ticketId]/assign - 指派工单
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ ticketId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    const { ticketId } = await params
    const body = await request.json()
    const { assignedTo } = body

    if (!assignedTo) {
      return NextResponse.json(
        { error: "assignedTo is required" },
        { status: 400 }
      )
    }

    // 检查工单是否存在
    const ticket = await getTicketById(ticketId)
    if (!ticket) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 })
    }

    // 指派工单
    await assignTicket(ticketId, assignedTo)

    // 获取管理员信息
    const { clerkClient } = await import('@clerk/nextjs/server')
    const client = await clerkClient()
    const adminUser = await client.users.getUser(userId)
    
    // 创建系统回复记录指派操作
    await createTicketReply({
      ticketId,
      content: `工单已被指派给负责人处理`,
      authorId: userId,
      authorEmail: adminUser.emailAddresses[0]?.emailAddress || '',
      authorName: adminUser.fullName || adminUser.firstName || '',
      authorRole: 'admin',
      replyType: 'assignment_change',
      isInternal: true
    })

    console.log(`[ADMIN] Ticket ${ticketId} assigned to ${assignedTo} by ${userId}`)

    await createAdminAction(userId, "ticket_assign", "ticket", ticketId, {
      actorRole: userRole,
      assignedTo,
    })

    return NextResponse.json({
      success: true,
      message: "工单指派成功"
    })

  } catch (error) {
    console.error("[ADMIN] Failed to assign ticket:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/support/tickets/[ticketId]/assign", "PATCH")
    return NextResponse.json(
      { error: "Failed to assign ticket" },
      { status: 500 }
    )
  }
}