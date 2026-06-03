import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { createClerkClient } from "@clerk/nextjs/server"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
})

// audit-exempt: read-only batch user lookup — POST is used only to carry the
// userIds array in the request body; this handler performs no mutation.
export async function POST(request: NextRequest) {
  try {
    await requirePlatformRole(["maintainer", "administrator", "super_admin","creator"])

    const { userIds } = await request.json()

    if (!userIds || !Array.isArray(userIds)) {
      return NextResponse.json({ error: "用户ID数组是必需的" }, { status: 400 })
    }

    if (userIds.length === 0) {
      return NextResponse.json({ users: {} })
    }

    if (userIds.length > 100) {
      return NextResponse.json({ error: "一次最多只能查询100个用户" }, { status: 400 })
    }

    console.log(`[SERVER] Batch fetching user info for ${userIds.length} users`)

    const users: Record<string, any> = {}

    // 处理系统用户
    if (userIds.includes("system")) {
      users["system"] = {
        id: "system",
        email: "system@example.com",
        first_name: "系统",
        last_name: "自动化",
        image_url: "/placeholder-user.jpg",
      }
    }

    // 过滤掉系统用户，只查询真实用户
    const realUserIds = userIds.filter(id => id !== "system")

    if (realUserIds.length > 0) {
      // 批量获取用户信息
      const userPromises = realUserIds.map(async (userId) => {
        try {
          const user = await clerkClient.users.getUser(userId)
          return {
            id: userId,
            user: {
              id: user.id,
              email: user.emailAddresses?.[0]?.emailAddress || null,
              first_name: user.firstName,
              last_name: user.lastName,
              image_url: user.imageUrl,
              phone_number: user.phoneNumbers?.[0]?.phoneNumber || null,
            }
          }
        } catch (error: any) {
          // 如果用户不存在，返回基本信息
          if (error.status === 404) {
            return {
              id: userId,
              user: {
                id: userId,
                email: null,
                first_name: null,
                last_name: null,
                image_url: null,
                phone_number: null,
              },
              notFound: true
            }
          }
          console.error(`[SERVER] Failed to fetch user ${userId}:`, error)
          return {
            id: userId,
            user: {
              id: userId,
              email: null,
              first_name: null,
              last_name: null,
              image_url: null,
              phone_number: null,
            },
            error: true
          }
        }
      })

      const userResults = await Promise.all(userPromises)
      
      // 将结果转换为对象格式
      userResults.forEach(result => {
        users[result.id] = result.user
      })
    }

    return NextResponse.json({ users })
  } catch (error) {
    console.error("[SERVER] Failed to batch fetch user info:", error)
    await captureApiError(error, "/api/admin/users/batch", "POST")
    return NextResponse.json({ error: "批量获取用户信息失败" }, { status: 500 })
  }
}