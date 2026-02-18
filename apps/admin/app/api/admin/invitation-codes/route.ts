import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { createInvitationCode, getInvitationCodes } from "@playkit/db"
import { sendInvitationEmail } from "@/lib/email"
import { captureApiError } from "@playkit/common/sentry"

// 获取邀请码列表
export async function GET(request: NextRequest) {
  try {
    const { userId: adminUserId } = await requireRole(["administrator", "super_admin", "creator"])
    
    const { searchParams } = new URL(request.url)
    const limit = parseInt(searchParams.get("limit") || "50")
    const offset = parseInt(searchParams.get("offset") || "0")
    const isActive = searchParams.get("isActive")
    
    console.log(`[SERVER] Admin ${adminUserId} requesting invitation codes`)
    
    const filters: any = { limit, offset }
    if (isActive !== null) {
      filters.isActive = isActive === "true"
    }
    
    const codes = await getInvitationCodes(filters)
    
    console.log(`[SERVER] Found ${codes.length} invitation codes`)
    
    return NextResponse.json({
      success: true,
      codes
    })
  } catch (error) {
    console.error("[SERVER] Failed to fetch invitation codes:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/invitation-codes", "GET")
    return NextResponse.json({ error: "获取邀请码列表失败" }, { status: 500 })
  }
}

// 创建新邀请码
export async function POST(request: NextRequest) {
  try {
    const { userId: adminUserId } = await requireRole(["administrator", "super_admin", "creator"])
    
    const body = await request.json()
    const { targetRole, targetContact, contactType, maxUses, expiresAt, metadata } = body
    
    if (!targetRole || !["developer", "maintainer", "administrator", "super_admin"].includes(targetRole)) {
      return NextResponse.json({ error: "目标角色无效" }, { status: 400 })
    }
    
    if (targetContact && contactType && !["email", "phone"].includes(contactType)) {
      return NextResponse.json({ error: "联系方式类型无效" }, { status: 400 })
    }
    
    console.log(`[SERVER] Admin ${adminUserId} creating invitation code for role: ${targetRole}`)

    const invitationCode = await createInvitationCode({
      creatorUserId: adminUserId,
      targetRole,
      targetContact,
      contactType,
      maxUses: maxUses || 1,
      expiresAt: expiresAt ? new Date(expiresAt) : undefined,
      metadata
    })

    console.log(`[SERVER] Created invitation code: ${invitationCode.code}`)

    // 如果提供了邮箱地址，发送邀请邮件
    let emailSent = false
    let emailError: string | undefined

    if (targetContact && contactType === 'email') {
      console.log(`[SERVER] Sending invitation email to: ${targetContact}`)
      const emailResult = await sendInvitationEmail(targetContact, invitationCode)
      emailSent = emailResult.success
      emailError = emailResult.error

      if (emailResult.success) {
        console.log(`[SERVER] Invitation email sent successfully to ${targetContact}`)
      } else {
        console.error(`[SERVER] Failed to send invitation email to ${targetContact}:`, emailError)
      }
    }

    return NextResponse.json({
      success: true,
      invitationCode,
      emailSent,
      emailError
    })
  } catch (error) {
    console.error("[SERVER] Failed to create invitation code:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/invitation-codes", "POST")
    return NextResponse.json({ error: "创建邀请码失败" }, { status: 500 })
  }
}