import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { createClerkClient } from "@clerk/nextjs/server"
import { recordInvitationAction } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
})

export async function POST(request: NextRequest) {
  try {
    const { userId: adminUserId } = await requireRole(["administrator", "super_admin", "creator"])
    
    const { invitationId } = await request.json()

    if (!invitationId) {
      return NextResponse.json({ error: "邀请ID是必需的" }, { status: 400 })
    }

    console.log(`[SERVER] Admin ${adminUserId} revoking invitation ${invitationId}`)

    try {
      // 直接撤销邀请
      const revokedInvitation = await clerkClient.invitations.revokeInvitation(invitationId)

      // 记录管理员操作
      const revokedAt = (revokedInvitation as unknown as { revokedAt?: number }).revokedAt
      await recordInvitationAction(
        adminUserId,
        "invitation_revoked",
        invitationId,
        revokedInvitation.emailAddress,
        (revokedInvitation.publicMetadata?.role as string) || "player",
        {
          revokedAt
        }
      )

      console.log(`[SERVER] Successfully revoked invitation ${invitationId} for ${revokedInvitation.emailAddress}`)

      return NextResponse.json({
        success: true,
        invitation: {
          id: revokedInvitation.id,
          emailAddress: revokedInvitation.emailAddress,
          status: revokedInvitation.status,
          revokedAt
        }
      })
    } catch (clerkError: any) {
      console.error("[SERVER] Clerk API error:", clerkError)
      
      if (clerkError.status === 404) {
        return NextResponse.json({ error: "邀请不存在" }, { status: 404 })
      }
      
      if (clerkError.status === 400) {
        return NextResponse.json({ error: "邀请已被撤销或已接受" }, { status: 400 })
      }
      
      throw clerkError
    }
  } catch (error) {
    console.error("[SERVER] Failed to revoke invitation:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, '/api/admin/invitations/revoke', 'POST')
    return NextResponse.json({ error: "撤销邀请失败" }, { status: 500 })
  }
}