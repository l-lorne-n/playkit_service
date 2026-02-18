import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { createClerkClient } from "@clerk/nextjs/server"
import { recordInvitationAction } from "@playkit/db"
import type { Roles } from "@playkit/auth"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
})

export async function POST(request: NextRequest) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requireRole(["administrator", "super_admin", "creator"])
    
    const { emailAddress, role } = await request.json()

    // 验证输入
    if (!emailAddress || !emailAddress.includes("@")) {
      return NextResponse.json({ error: "请提供有效的邮箱地址" }, { status: 400 })
    }

    if (!role || !["developer", "maintainer", "administrator"].includes(role)) {
      return NextResponse.json({ error: "无效的角色类型" }, { status: 400 })
    }

    // 权限检查：只有creator可以邀请administrator
    if (role === "administrator" && adminRole !== "creator") {
      return NextResponse.json({ error: "只有创建者可以邀请管理员" }, { status: 403 })
    }

    console.log(`[SERVER] Admin ${adminUserId} (${adminRole}) creating invitation for ${emailAddress} with role ${role}`)

    try {
      // 创建邀请
      const invitation = await clerkClient.invitations.createInvitation({
        emailAddress,
        redirectUrl: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard`,
        publicMetadata: {
          role: role
        },
        notify: true, // 发送邮件通知
        ignoreExisting: false // 不忽略已存在的邀请
      })

      // 记录管理员操作
      await recordInvitationAction(
        adminUserId,
        "invitation_sent",
        invitation.id,
        emailAddress,
        role,
        {
          adminRole,
          invitationStatus: invitation.status
        }
      )

      console.log(`[SERVER] Successfully created invitation ${invitation.id} for ${emailAddress}`)

      return NextResponse.json({
        success: true,
        invitation: {
          id: invitation.id,
          emailAddress: invitation.emailAddress,
          role: role,
          status: invitation.status,
          createdAt: invitation.createdAt
        }
      })
    } catch (clerkError: any) {
      console.error("[SERVER] Clerk API error:", clerkError)
      
      // 处理常见的Clerk错误
      if (clerkError.status === 400) {
        if (clerkError.errors?.[0]?.code === "form_identifier_exists") {
          return NextResponse.json({ error: "该邮箱已被邀请或已注册" }, { status: 400 })
        }
      }
      
      throw clerkError
    }
  } catch (error) {
    console.error("[SERVER] Failed to create invitation:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/invitations/create", "POST")
    return NextResponse.json({ error: "创建邀请失败" }, { status: 500 })
  }
}