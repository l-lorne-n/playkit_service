import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { createClerkClient } from "@clerk/nextjs/server"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
})

export async function GET(request: NextRequest) {
  try {
    const { userId: adminUserId } = await requireRole(["administrator", "super_admin", "creator"])
    
    console.log(`[SERVER] Admin ${adminUserId} requesting invitation list`)

    // 获取所有待处理的邀请
    const invitations = await clerkClient.invitations.getInvitationList()
    
    // 格式化邀请数据
    const formattedInvitations = invitations.data.map(invitation => ({
      id: invitation.id,
      emailAddress: invitation.emailAddress,
      role: invitation.publicMetadata?.role || "player",
      status: invitation.status,
      createdAt: invitation.createdAt,
      updatedAt: invitation.updatedAt,
      revokedAt: (invitation as unknown as { revokedAt?: number }).revokedAt || null,
    }))

    console.log(`[SERVER] Found ${formattedInvitations.length} invitations`)

    return NextResponse.json({
      success: true,
      invitations: formattedInvitations,
      totalCount: invitations.totalCount
    })
  } catch (error) {
    console.error("[SERVER] Failed to fetch invitations:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, '/api/admin/invitations/list', 'GET')
    return NextResponse.json({ error: "获取邀请列表失败" }, { status: 500 })
  }
}