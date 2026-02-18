import { type NextRequest, NextResponse } from "next/server"
import { auth, currentUser, clerkClient } from "@clerk/nextjs/server"
import { useInvitationCode } from "@/lib/database"
import { getCurrentRole, compareRoles } from "@playkit/auth/server"
import type { Roles } from "@playkit/auth/server"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// 使用邀请码（需要用户已登录）
export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.LOGIN_REQUIRED_FOR_INVITATION), code: ERROR_CODES.LOGIN_REQUIRED_FOR_INVITATION }, { status: 401 })
    }

    const user = await currentUser()
    if (!user) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_GET_USER_INFO), code: ERROR_CODES.FAILED_TO_GET_USER_INFO }, { status: 401 })
    }

    const body = await request.json()
    const { code } = body

    if (!code || typeof code !== "string") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVITATION_CODE_REQUIRED), code: ERROR_CODES.INVITATION_CODE_REQUIRED }, { status: 400 })
    }
    
    console.log(`[SERVER] User ${userId} attempting to use invitation code: ${code}`)
    
    // 获取用户联系信息
    const userEmail = user.emailAddresses.find(email => email.id === user.primaryEmailAddressId)?.emailAddress
    const userPhone = user.phoneNumbers.find(phone => phone.id === user.primaryPhoneNumberId)?.phoneNumber
    
    // 使用邀请码
    const result = await useInvitationCode({
      code: code.trim(),
      userId,
      userEmail,
      userPhone,
      userAgent: request.headers.get("user-agent") || undefined,
      ipAddress: request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || undefined
    })
    
    if (!result.success) {
      return NextResponse.json({ 
        error: result.error || "使用邀请码失败" 
      }, { status: 400 })
    }
    
    console.log(`[SERVER] Successfully applied invitation code for user ${userId}, assigned role: ${result.assignedRole}`)

    // 获取当前用户角色并比较
    const currentRole = await getCurrentRole()
    const targetRole = result.assignedRole as Roles
    const roleComparison = compareRoles(currentRole, targetRole)

    // 如果当前角色已经是目标角色或更高，不更新角色
    if (roleComparison.isSameOrLower) {
      console.log(`[SERVER] User ${userId} already has ${currentRole} role, invitation code targets ${targetRole}`)
      return NextResponse.json({
        success: true,
        assignedRole: result.assignedRole,
        currentRole,
        message: "您已经拥有此权限或更高权限",
        noRoleChange: true,
        invitation: result.invitation
      })
    }

    // 使用正确的方法设置用户角色（采用与admin API相同的逻辑）
    try {
      const client = await clerkClient()

      // 只有在需要升级时才更新角色，并且不保存invitation_code到publicMetadata
      await client.users.updateUserMetadata(userId, {
        publicMetadata: {
          ...user.publicMetadata,
          role: result.assignedRole === "player" ? undefined : result.assignedRole
          // 移除 invitation_code: code.trim()
        },
      })

      console.log(`[SERVER] Successfully upgraded user ${userId} from ${currentRole} to ${targetRole}`)

      // 检查是否需要创建开发者账户（与admin API相同的逻辑）
      const isDeveloperOrAbove = result.assignedRole ? ['developer', 'maintainer', 'administrator', 'super_admin', 'creator'].includes(result.assignedRole) : false
      const wasPlayerBefore = !user.publicMetadata?.role || user.publicMetadata.role === "player"
      
      if (isDeveloperOrAbove && wasPlayerBefore) {
        console.log("[SERVER] User promoted to developer+, checking/creating developer account")
        
        try {
          const { getDeveloperAccount, createDeveloperAccount } = await import("@/lib/database")
          
          // 检查是否已有开发者账户
          const existingAccount = await getDeveloperAccount(userId)
          if (!existingAccount) {
            // 创建开发者账户
            const newAccount = await createDeveloperAccount(userId)
            console.log("[SERVER] Created developer account:", newAccount.id)
          } else {
            console.log("[SERVER] Developer account already exists:", existingAccount.id)
          }
        } catch (error) {
          console.error("[SERVER] Failed to create developer account:", error)
          // 不阻止角色更新，只记录错误
        }
      }

    } catch (error) {
      console.error(`[SERVER] Failed to update user role or metadata:`, error)
      // 返回错误，因为角色更新是关键步骤
      return NextResponse.json({ 
        error: `邀请码已使用但角色更新失败: ${error instanceof Error ? error.message : '未知错误'}` 
      }, { status: 500 })
    }
    
    return NextResponse.json({
      success: true,
      assignedRole: result.assignedRole,
      invitation: result.invitation
    })
  } catch (error) {
    console.error("[SERVER] Failed to use invitation code:", error)
    await captureApiError(error, "/api/invitation-codes/use", "POST")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVITATION_CODE_USE_ERROR), code: ERROR_CODES.INVITATION_CODE_USE_ERROR }, { status: 500 })
  }
}