import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { createClerkClient } from "@clerk/nextjs/server"
import { getAllRoleUsers } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
})

// 权限层级定义 - 与 roles.ts 保持一致
const roleHierarchy: Record<string, number> = {
  'player': 1,
  'developer': 2,
  'maintainer': 3,
  'administrator': 4,
  'super_admin': 5,
  'creator': 6
}

// 检查用户是否可以被当前管理员看到
function canViewUser(adminRole: string, targetRole: string): boolean {
  const adminLevel = roleHierarchy[adminRole] || 0
  const targetLevel = roleHierarchy[targetRole] || 0
  
  // 管理员不能看到权限等级 >= 自己的用户
  return targetLevel < adminLevel
}

export async function GET(request: NextRequest) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    
    const { searchParams } = new URL(request.url)
    const filter = searchParams.get("filter") // "all" | "non-players"
    const limit = parseInt(searchParams.get("limit") || "50")
    const offset = parseInt(searchParams.get("offset") || "0")
    
    console.log(`[SERVER] Admin ${adminUserId} requesting users list, filter: ${filter}, limit: ${limit}, offset: ${offset}`)

    if (filter === "non-players") {
      // 使用缓存表获取非玩家用户
      console.log("[SERVER] Fetching non-player users from cache")
      
      const roleUsers = await getAllRoleUsers()
      const allNonPlayerIds = Object.values(roleUsers).flat() as string[]
      
      if (allNonPlayerIds.length === 0) {
        return NextResponse.json({
          users: [],
          totalCount: 0,
          hasMore: false
        })
      }

      // 分页处理
      const paginatedIds = allNonPlayerIds.slice(offset, offset + limit)
      
      // 批量获取用户详细信息
      const users = await Promise.all(
        paginatedIds.map(async (userId) => {
          try {
            const user = await clerkClient.users.getUser(userId)
            return {
              id: user.id,
              email: user.emailAddresses?.[0]?.emailAddress || null,
              phoneNumber: user.phoneNumbers?.[0]?.phoneNumber || null,
              firstName: user.firstName,
              lastName: user.lastName,
              fullName: `${user.firstName || ""} ${user.lastName || ""}`.trim() || 
                       user.emailAddresses?.[0]?.emailAddress || 
                       "Unknown User",
              imageUrl: user.imageUrl,
              role: user.publicMetadata?.role || "player",
              createdAt: user.createdAt,
              lastSignInAt: user.lastSignInAt,
              emailVerified: user.emailAddresses?.[0]?.verification?.status === "verified",
              banned: user.banned
            }
          } catch (error) {
            console.error(`[SERVER] Failed to fetch user ${userId}:`, error)
            return null
          }
        })
      )

      const validUsers = users.filter(user => user !== null)
      
      // 根据权限过滤用户 - 管理员不能看到权限等级 >= 自己的用户
      const filteredUsers = validUsers.filter(user => 
        canViewUser(adminRole, user.role as string)
      )
      
      console.log(`[SERVER] Admin ${adminRole} can view ${filteredUsers.length}/${validUsers.length} users`)
      
      return NextResponse.json({
        users: filteredUsers,
        totalCount: filteredUsers.length, // 注意：这里应该返回过滤后的总数
        hasMore: offset + limit < filteredUsers.length
      })
    } else {
      // 使用Clerk API获取全部用户
      console.log("[SERVER] Fetching all users from Clerk")
      
      const userList = await clerkClient.users.getUserList({
        limit,
        offset
      })
      
      const formattedUsers = userList.data.map(user => ({
        id: user.id,
        email: user.emailAddresses?.[0]?.emailAddress || null,
        phoneNumber: user.phoneNumbers?.[0]?.phoneNumber || null,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: `${user.firstName || ""} ${user.lastName || ""}`.trim() || 
                 user.emailAddresses?.[0]?.emailAddress || 
                 "Unknown User",
        imageUrl: user.imageUrl,
        role: user.publicMetadata?.role || "player",
        createdAt: user.createdAt,
        lastSignInAt: user.lastSignInAt,
        emailVerified: user.emailAddresses?.[0]?.verification?.status === "verified",
        banned: user.banned
      }))
      
      // 根据权限过滤用户 - 管理员不能看到权限等级 >= 自己的用户
      const filteredUsers = formattedUsers.filter(user => 
        canViewUser(adminRole, user.role as string)
      )
      
      console.log(`[SERVER] Admin ${adminRole} can view ${filteredUsers.length}/${formattedUsers.length} users from Clerk`)
      
      return NextResponse.json({
        users: filteredUsers,
        totalCount: filteredUsers.length, // 注意：这里的分页逻辑需要改进
        hasMore: filteredUsers.length === limit
      })
    }
  } catch (error) {
    console.error("[SERVER] Failed to fetch users:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/users/all", "GET")
    return NextResponse.json({ error: "获取用户列表失败" }, { status: 500 })
  }
}