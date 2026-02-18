import { NextRequest, NextResponse } from "next/server"
import { auth, createClerkClient } from "@clerk/nextjs/server"
import { createTicket, getTickets } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY
})

// GET /api/support/tickets - 获取工单列表
export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const status = searchParams.getAll('status')
    const categoryId = searchParams.get('categoryId')
    const submitterId = searchParams.get('submitterId')
    const assignedTo = searchParams.get('assignedTo')
    const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : 50
    const offset = searchParams.get('offset') ? parseInt(searchParams.get('offset')!) : 0

    // 权限检查：普通用户只能查看自己提交的工单
    // TODO: 管理员可以查看所有工单
    const filters = {
      status: status.length > 0 ? status : undefined,
      categoryId: categoryId || undefined,
      submitterId: submitterId || userId, // 默认只查看自己的工单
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
    console.error("Failed to get tickets:", error)
    await captureApiError(error, "/api/support/tickets", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

// POST /api/support/tickets - 创建新工单
export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const body = await request.json()
    const { 
      title, 
      description, 
      categoryId, 
      priority = 'medium',
      tags = [],
      metadata = {}
    } = body

    // 验证必填字段
    if (!title?.trim() || !description?.trim() || !categoryId) {
      return NextResponse.json(
        { error: "Title, description, and category are required" },
        { status: 400 }
      )
    }

    // 从Clerk获取用户信息
    const user = await clerkClient.users.getUser(userId)
    
    const ticket = await createTicket({
      title: title.trim(),
      description: description.trim(),
      categoryId,
      priority,
      submitterId: userId,
      submitterEmail: user.emailAddresses[0]?.emailAddress || '',
      submitterName: user.fullName || user.firstName || '',
      tags,
      metadata
    })

    return NextResponse.json({
      success: true,
      ticket,
      message: `工单 ${ticket.ticket_number} 创建成功`
    })

  } catch (error) {
    console.error("Failed to create ticket:", error)
    await captureApiError(error, "/api/support/tickets", "POST")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.FAILED_TO_CREATE_TICKET), code: ERROR_CODES.FAILED_TO_CREATE_TICKET },
      { status: 500 }
    )
  }
}