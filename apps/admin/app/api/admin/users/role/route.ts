import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { createClerkClient } from "@clerk/nextjs/server"
import { createAdminAction, createDeveloperAccount, getDeveloperAccount } from "@playkit/db"
import type { Roles } from "@playkit/auth"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
})

// 设置用户角色
export async function POST(request: NextRequest) {
  try {
    const { userId: adminUserId } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { userId, role } = await request.json()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.USER_ID_REQUIRED), code: ERROR_CODES.USER_ID_REQUIRED }, { status: 400 })
    }

    if (!role || !["player", "developer", "maintainer", "administrator", "super_admin", "creator"].includes(role)) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_ROLE), code: ERROR_CODES.INVALID_ROLE }, { status: 400 })
    }

    // 获取管理员角色信息
    const { userRole: adminRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    
    // 获取目标用户信息
    const targetUser = await clerkClient.users.getUser(userId)
    const currentRole = targetUser.publicMetadata?.role || "player"

    // 权限检查
    // 1. 不允许非creator用户设置creator角色
    if (role === "creator" && adminRole !== "creator") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.ONLY_CREATOR_CAN_SET_CREATOR), code: ERROR_CODES.ONLY_CREATOR_CAN_SET_CREATOR }, { status: 403 })
    }

    // 2. 不允许降级creator角色（只有creator自己可以）
    if (currentRole === "creator" && role !== "creator" && adminRole !== "creator") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.ONLY_CREATOR_CAN_MODIFY_CREATOR), code: ERROR_CODES.ONLY_CREATOR_CAN_MODIFY_CREATOR }, { status: 403 })
    }

    // 3. super_admin权限管理
    if (role === "super_admin" && adminRole !== "creator") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.ONLY_CREATOR_CAN_SET_SUPERADMIN), code: ERROR_CODES.ONLY_CREATOR_CAN_SET_SUPERADMIN }, { status: 403 })
    }

    // 4. 不允许降级super_admin角色（只有creator可以）
    if (currentRole === "super_admin" && role !== "super_admin" && adminRole !== "creator") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.ONLY_CREATOR_CAN_MODIFY_SUPERADMIN), code: ERROR_CODES.ONLY_CREATOR_CAN_MODIFY_SUPERADMIN }, { status: 403 })
    }

    // 5. 不允许administrator降级其他administrator或super_admin（除非是creator或super_admin）
    if (currentRole === "administrator" && adminRole === "administrator" && role !== "administrator") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.ADMIN_CANNOT_DOWNGRADE_ADMIN), code: ERROR_CODES.ADMIN_CANNOT_DOWNGRADE_ADMIN }, { status: 403 })
    }

    // 6. super_admin可以管理除creator外的所有角色
    if (adminRole === "super_admin" && currentRole === "creator") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.SUPERADMIN_CANNOT_MODIFY_CREATOR), code: ERROR_CODES.SUPERADMIN_CANNOT_MODIFY_CREATOR }, { status: 403 })
    }

    // 7. 不允许给自己提升到creator角色
    if (adminUserId === userId && role === "creator") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.CANNOT_PROMOTE_SELF_TO_CREATOR), code: ERROR_CODES.CANNOT_PROMOTE_SELF_TO_CREATOR }, { status: 403 })
    }

    console.log(`[SERVER] Admin ${adminUserId} (${adminRole}) setting role ${role} for user ${userId} (current: ${currentRole})`)

    try {
      
      // 更新用户角色
      const updatedUser = await clerkClient.users.updateUserMetadata(userId, {
        publicMetadata: { 
          role: role === "player" ? undefined : role 
        },
      })

      // 🔄 缓存同步由webhook自动处理
      console.log("[SERVER] Role cache will be updated automatically via webhook")

      // 检查是否需要创建开发者账户
      const isDeveloperOrAbove = ['developer', 'maintainer', 'administrator', 'super_admin', 'creator'].includes(role)
      const wasPlayerBefore = !targetUser.publicMetadata?.role || targetUser.publicMetadata.role === "player"
      
      if (isDeveloperOrAbove && wasPlayerBefore) {
        console.log("[SERVER] User promoted to developer+, checking/creating developer account")
        
        try {
          // 检查是否已有开发者账户
          const existingAccount = await getDeveloperAccount(userId)
          if (!existingAccount) {
            // 创建开发者账户（礼品需要手动领取）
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

      // 记录管理员操作
      await createAdminAction(
        adminUserId,
        "user_role_update",
        "user",
        userId,
        {
          targetUser: {
            id: targetUser.id,
            email: targetUser.emailAddresses?.[0]?.emailAddress,
            name: `${targetUser.firstName || ""} ${targetUser.lastName || ""}`.trim(),
          },
          oldRole: targetUser.publicMetadata?.role || "player",
          newRole: role,
        }
      )

      return NextResponse.json({
        success: true,
        user: {
          id: updatedUser.id,
          role: role,
          metadata: updatedUser.publicMetadata,
        },
      })
    } catch (clerkError: any) {
      console.error("[SERVER] Clerk API error:", clerkError)
      if (clerkError.status === 404) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.USER_NOT_FOUND), code: ERROR_CODES.USER_NOT_FOUND }, { status: 404 })
      }
      throw clerkError
    }
  } catch (error) {
    console.error("[SERVER] Failed to update user role:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/users/role", "POST")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_SET_ROLE), code: ERROR_CODES.FAILED_TO_SET_ROLE }, { status: 500 })
  }
}

// 移除用户角色（重置为player）
export async function DELETE(request: NextRequest) {
  try {
    const { userId: adminUserId } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { userId } = await request.json()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.USER_ID_REQUIRED), code: ERROR_CODES.USER_ID_REQUIRED }, { status: 400 })
    }

    console.log(`[SERVER] Admin ${adminUserId} removing role for user ${userId}`)

    try {
      // 获取目标用户信息
      const targetUser = await clerkClient.users.getUser(userId)
      const oldRole = targetUser.publicMetadata?.role || "player"

      // 移除角色（设置为player）
      const updatedUser = await clerkClient.users.updateUserMetadata(userId, {
        publicMetadata: { 
          role: undefined 
        },
      })

      // 🔄 缓存同步由webhook自动处理
      console.log("[SERVER] Role cache will be updated automatically via webhook")

      // 记录管理员操作
      await createAdminAction(
        adminUserId,
        "user_role_remove",
        "user",
        userId,
        {
          targetUser: {
            id: targetUser.id,
            email: targetUser.emailAddresses?.[0]?.emailAddress,
            name: `${targetUser.firstName || ""} ${targetUser.lastName || ""}`.trim(),
          },
          oldRole: oldRole,
          newRole: "player",
        }
      )

      return NextResponse.json({
        success: true,
        user: {
          id: updatedUser.id,
          role: "player",
          metadata: updatedUser.publicMetadata,
        },
      })
    } catch (clerkError: any) {
      console.error("[SERVER] Clerk API error:", clerkError)
      if (clerkError.status === 404) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.USER_NOT_FOUND), code: ERROR_CODES.USER_NOT_FOUND }, { status: 404 })
      }
      throw clerkError
    }
  } catch (error) {
    console.error("[SERVER] Failed to remove user role:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/users/role", "DELETE")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_SET_ROLE), code: ERROR_CODES.FAILED_TO_SET_ROLE }, { status: 500 })
  }
}