import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { createClerkClient } from "@clerk/nextjs/server"
import { createAdminAction } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
})

// 封禁用户
export async function POST(request: NextRequest) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { userId } = await request.json()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.USER_ID_REQUIRED), code: ERROR_CODES.USER_ID_REQUIRED }, { status: 400 })
    }

    // 获取目标用户信息
    const targetUser = await clerkClient.users.getUser(userId)
    const currentRole = targetUser.publicMetadata?.role || "player"

    // 权限检查
    if (adminRole === "administrator" && (currentRole === "creator" || currentRole === "super_admin" || currentRole === "administrator")) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.CANNOT_BAN_HIGHER_ROLE), code: ERROR_CODES.CANNOT_BAN_HIGHER_ROLE }, { status: 403 })
    }

    if (adminRole === "super_admin" && currentRole === "creator") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.CANNOT_BAN_HIGHER_ROLE), code: ERROR_CODES.CANNOT_BAN_HIGHER_ROLE }, { status: 403 })
    }

    console.log(`[SERVER] Admin ${adminUserId} (${adminRole}) banning user ${userId} (${currentRole})`)

    try {
      // 使用Clerk的banUser API
      await clerkClient.users.banUser(userId)

      console.log(`[SERVER] User ${userId} has been banned successfully`)

      await createAdminAction(adminUserId, "user_ban", "user", userId, {
        actorRole: adminRole,
        targetRole: currentRole,
      })

      return NextResponse.json({
        success: true,
        message: "用户已成功封禁"
      })
    } catch (clerkError: any) {
      console.error("[SERVER] Clerk ban user error:", clerkError)
      
      if (clerkError.errors?.[0]?.code === "user_already_banned") {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.USER_ALREADY_BANNED), code: ERROR_CODES.USER_ALREADY_BANNED }, { status: 400 })
      }

      throw new Error("Clerk封禁操作失败")
    }
  } catch (error) {
    console.error("[SERVER] Failed to ban user:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/users/ban", "POST")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_BAN_USER), code: ERROR_CODES.FAILED_TO_BAN_USER }, { status: 500 })
  }
}

// 解封用户
export async function DELETE(request: NextRequest) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { userId } = await request.json()

    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.USER_ID_REQUIRED), code: ERROR_CODES.USER_ID_REQUIRED }, { status: 400 })
    }

    // 获取目标用户信息
    const targetUser = await clerkClient.users.getUser(userId)
    const currentRole = targetUser.publicMetadata?.role || "player"

    // 权限检查（与封禁相同）
    if (adminRole === "administrator" && (currentRole === "creator" || currentRole === "super_admin" || currentRole === "administrator")) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.CANNOT_UNBAN_HIGHER_ROLE), code: ERROR_CODES.CANNOT_UNBAN_HIGHER_ROLE }, { status: 403 })
    }

    if (adminRole === "super_admin" && currentRole === "creator") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.CANNOT_UNBAN_HIGHER_ROLE), code: ERROR_CODES.CANNOT_UNBAN_HIGHER_ROLE }, { status: 403 })
    }

    console.log(`[SERVER] Admin ${adminUserId} (${adminRole}) unbanning user ${userId} (${currentRole})`)

    try {
      // 使用Clerk的unbanUser API
      await clerkClient.users.unbanUser(userId)

      console.log(`[SERVER] User ${userId} has been unbanned successfully`)

      await createAdminAction(adminUserId, "user_unban", "user", userId, {
        actorRole: adminRole,
        targetRole: currentRole,
      })

      return NextResponse.json({
        success: true,
        message: "用户已成功解封"
      })
    } catch (clerkError: any) {
      console.error("[SERVER] Clerk unban user error:", clerkError)
      
      if (clerkError.errors?.[0]?.code === "user_not_banned") {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.USER_NOT_BANNED), code: ERROR_CODES.USER_NOT_BANNED }, { status: 400 })
      }

      throw new Error("Clerk解封操作失败")
    }
  } catch (error) {
    console.error("[SERVER] Failed to unban user:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/users/ban", "DELETE")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_UNBAN_USER), code: ERROR_CODES.FAILED_TO_UNBAN_USER }, { status: 500 })
  }
}