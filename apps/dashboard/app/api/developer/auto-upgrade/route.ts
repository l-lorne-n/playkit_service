import { type NextRequest, NextResponse } from "next/server"
import { auth, currentUser, clerkClient } from "@clerk/nextjs/server"
import { createDeveloperAccount, getDeveloperAccount, createAdminAction } from "@/lib/database"
import { getCurrentRole } from "@/utils/roles"
import type { Roles } from "@/types/globals"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

/**
 * 自动升级为开发者
 * 仅在 REQUIRE_INVITATION_CODE=false 时使用
 * 用户填写表单后立即升级为 developer，无需等待审核
 */
export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.DEVELOPER_UPGRADE_LOGIN_REQUIRED), code: ERROR_CODES.DEVELOPER_UPGRADE_LOGIN_REQUIRED }, { status: 401 })
    }

    // 检查是否启用了自动升级模式
    const requireInvitationCode = process.env.REQUIRE_INVITATION_CODE !== 'false'
    if (requireInvitationCode) {
      return NextResponse.json({
        error: "自动升级功能未启用，请使用邀请码或等待审核"
      }, { status: 403 })
    }

    const user = await currentUser()
    if (!user) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_GET_USER_INFO), code: ERROR_CODES.FAILED_TO_GET_USER_INFO }, { status: 401 })
    }

    // 检查当前角色
    const currentRole = await getCurrentRole()
    if (currentRole !== 'player') {
      return NextResponse.json({
        error: `您已经是 ${currentRole}，无需再次申请`,
        currentRole
      }, { status: 400 })
    }

    // 获取表单数据（用于记录）
    const body = await request.json()
    const { name, email, experience } = body

    console.log(`[AUTO-UPGRADE] User ${userId} applying for auto-upgrade to developer`)

    // 升级用户为 developer
    try {
      const client = await clerkClient()
      await client.users.updateUserMetadata(userId, {
        publicMetadata: {
          ...user.publicMetadata,
          role: 'developer'
        },
      })

      console.log(`[AUTO-UPGRADE] Successfully upgraded user ${userId} to developer`)
    } catch (error) {
      console.error(`[AUTO-UPGRADE] Failed to update user role:`, error)
      return NextResponse.json({
        error: `角色升级失败: ${error instanceof Error ? error.message : '未知错误'}`
      }, { status: 500 })
    }

    // 创建开发者账户
    try {
      const existingAccount = await getDeveloperAccount(userId)
      if (!existingAccount) {
        const newAccount = await createDeveloperAccount(userId)
        console.log("[AUTO-UPGRADE] Created developer account:", newAccount.id)
      } else {
        console.log("[AUTO-UPGRADE] Developer account already exists:", existingAccount.id)
      }
    } catch (error) {
      console.error("[AUTO-UPGRADE] Failed to create developer account:", error)
      // 不阻止升级，只记录错误
    }

    // 记录管理员操作
    try {
      await createAdminAction(
        "system",
        "user_auto_upgraded_to_developer",
        "user",
        userId,
        {
          user: {
            id: userId,
            email: user.emailAddresses[0]?.emailAddress,
            name: user.fullName || user.firstName || "Unknown"
          },
          oldRole: currentRole,
          newRole: "developer",
          applicationData: {
            name,
            email,
            experience
          },
          source: "auto_upgrade",
          requireInvitationCode: false
        }
      )
      console.log(`[AUTO-UPGRADE] Recorded admin action for auto-upgrade`)
    } catch (actionError) {
      console.error(`[AUTO-UPGRADE] Failed to record admin action:`, actionError)
    }

    return NextResponse.json({
      success: true,
      message: "恭喜！您已成功升级为开发者",
      role: "developer"
    })

  } catch (error) {
    console.error("[AUTO-UPGRADE] Error during auto-upgrade:", error)
    await captureApiError(error, "/api/developer/auto-upgrade", "POST")
    return NextResponse.json({
      error: "升级过程中发生错误，请稍后重试"
    }, { status: 500 })
  }
}
