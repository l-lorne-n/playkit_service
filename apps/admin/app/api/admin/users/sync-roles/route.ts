import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { createClerkClient } from "@clerk/nextjs/server"
import { createAdminAction, syncUserRoleToCache, getAllCachedUsers } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
})

export async function POST(request: NextRequest) {
  try {
    const { userId: adminUserId } = await requireRole(["creator"])
    
    const { userIds, syncAll } = await request.json()
    
    let syncCount = 0
    let errorCount = 0
    const errors: Array<{userId: string, error: string}> = []
    
    console.log(`[SERVER] Role sync initiated by creator ${adminUserId}`)
    
    if (syncAll) {
      // 从Clerk获取所有用户并同步到缓存
      console.log("[SERVER] Fetching all users from Clerk and syncing to cache...")
      
      let offset = 0
      const limit = 100 // Clerk API每次最多返回100个用户
      let hasMore = true
      
      while (hasMore) {
        try {
          console.log(`[SERVER] Fetching users with offset ${offset}, limit ${limit}`)
          
          // 获取用户列表
          const userList = await clerkClient.users.getUserList({
            limit,
            offset
          })
          
          console.log(`[SERVER] Retrieved ${userList.data.length} users from Clerk`)
          
          // 同步每个用户的角色
          for (const clerkUser of userList.data) {
            try {
              const clerkRole = (clerkUser.publicMetadata?.role as string) || "player"
              await syncUserRoleToCache(clerkUser.id, clerkRole)
              syncCount++
              
              if (syncCount % 50 === 0) {
                console.log(`[SERVER] Synced ${syncCount} users so far...`)
              }
            } catch (error) {
              console.error(`Failed to sync user ${clerkUser.id}:`, error)
              errors.push({
                userId: clerkUser.id,
                error: error instanceof Error ? error.message : "未知错误"
              })
              errorCount++
            }
          }
          
          // 检查是否还有更多用户
          hasMore = userList.data.length === limit
          offset += limit
          
          // 防止无限循环
          if (offset > 10000) {
            console.warn("[SERVER] Reached maximum offset limit (10000), stopping sync")
            break
          }
          
        } catch (error) {
          console.error(`[SERVER] Failed to fetch users at offset ${offset}:`, error)
          errors.push({
            userId: `batch_${offset}`,
            error: error instanceof Error ? error.message : "获取用户列表失败"
          })
          errorCount++
          break
        }
      }
    } else if (userIds && Array.isArray(userIds)) {
      // 同步指定用户列表
      console.log(`[SERVER] Syncing specific users: ${userIds.join(", ")}`)
      for (const userId of userIds) {
        try {
          const clerkUser = await clerkClient.users.getUser(userId)
          const clerkRole = String(clerkUser.publicMetadata?.role || "player")
          await syncUserRoleToCache(userId, clerkRole)
          syncCount++
        } catch (error) {
          console.error(`Failed to sync user ${userId}:`, error)
          errors.push({
            userId: userId,
            error: error instanceof Error ? error.message : "未知错误"
          })
          errorCount++
        }
      }
    } else {
      return NextResponse.json({ error: "需要指定userIds数组或设置syncAll为true" }, { status: 400 })
    }

    // 记录管理员操作
    await createAdminAction(
      adminUserId,
      "sync_user_roles",
      "system",
      "role_cache",
      { 
        syncCount, 
        errorCount, 
        syncAll: !!syncAll,
        userIds: syncAll ? undefined : userIds,
        errors: errors.length > 0 ? errors : undefined
      }
    )

    const message = `同步完成：成功 ${syncCount} 个，失败 ${errorCount} 个`
    console.log(`[SERVER] Role sync completed: ${message}`)

    return NextResponse.json({
      success: true,
      syncCount,
      errorCount,
      errors: errors.length > 0 ? errors : undefined,
      message
    })
  } catch (error) {
    console.error("[SERVER] Failed to sync roles:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "只有创建者可以执行角色同步" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/users/sync-roles", "POST")
    return NextResponse.json({ error: "同步失败" }, { status: 500 })
  }
}