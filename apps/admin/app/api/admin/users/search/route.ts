import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { createClerkClient } from "@clerk/nextjs/server"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    const { userId: adminUserId } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const query = searchParams.get("query")
    const limit = parseInt(searchParams.get("limit") || "20")
    const offset = parseInt(searchParams.get("offset") || "0")

    if (!query) {
      return NextResponse.json({ error: "搜索内容是必需的" }, { status: 400 })
    }

    console.log(`[SERVER] Admin ${adminUserId} searching for users with query: ${query}, limit: ${limit}, offset: ${offset}`)

    // 创建 Clerk 客户端实例
    const clerkClient = createClerkClient({
      secretKey: process.env.CLERK_SECRET_KEY,
    })

    let users: any[] = []

    // 判断输入是邮箱还是手机号
    const isEmail = query.includes("@")
    const isPhone = /^[+]?[1-9][\d]{0,15}$/.test(query.replace(/[\s\-$$$$]/g, ""))
    const isUserId = query.startsWith("user_") // Clerk用户ID格式

    try {
      if (isEmail) {
        // 按邮箱搜索
        const emailUsers = await clerkClient.users.getUserList({
          emailAddress: [query],
          limit: limit,
          offset: offset,
        })
        users = emailUsers.data
      } else if (isPhone) {
        // 按手机号搜索
        const phoneUsers = await clerkClient.users.getUserList({
          phoneNumber: [query],
          limit: limit,
          offset: offset,
        })
        users = phoneUsers.data
      } else if (isUserId) {
        // 按用户ID搜索
        try {
          const user = await clerkClient.users.getUser(query)
          users = [user]
        } catch (error) {
          // 用户不存在，返回空数组
          users = []
        }
      } else {
        // 使用 Clerk 的 query 参数进行模糊搜索
        // 这个参数可以匹配邮箱、手机号、用户名、Web3钱包地址、用户ID、姓名
        const searchResults = await clerkClient.users.getUserList({
          query: query,
          limit: limit,
          offset: offset,
        })
        users = searchResults.data
      }
    } catch (clerkError) {
      console.error("[SERVER] Clerk API error:", clerkError)
      return NextResponse.json({ error: "搜索服务暂时不可用" }, { status: 503 })
    }

    // 去重（以防同时搜索时有重复）
    const uniqueUsers = users.filter((user, index, self) => index === self.findIndex((u) => u.id === user.id))

    // 格式化用户数据
    const formattedUsers = uniqueUsers.map(user => {
      const primaryEmail = user.emailAddresses?.find((email: any) => email.id === user.primaryEmailAddressId)
      const primaryPhone = user.phoneNumbers?.find((phone: any) => phone.id === user.primaryPhoneNumberId)

      return {
        id: user.id,
        email: primaryEmail?.emailAddress || null,
        phoneNumber: primaryPhone?.phoneNumber || null,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
                 primaryEmail?.emailAddress ||
                 primaryPhone?.phoneNumber ||
                 user.id,
        imageUrl: user.imageUrl,
        role: user.publicMetadata?.role || "player",
        createdAt: user.createdAt,
        lastSignInAt: user.lastSignInAt,
        emailVerified: user.emailAddresses?.[0]?.verification?.status === "verified",
        banned: user.banned
      }
    })

    return NextResponse.json({
      users: formattedUsers,
      totalCount: formattedUsers.length,
      hasMore: formattedUsers.length === limit,
      query: query
    })
  } catch (error) {
    console.error("[SERVER] Failed to search user:", error)
    await captureApiError(error, "/api/admin/users/search", "GET")
    return NextResponse.json({ error: "搜索用户失败" }, { status: 500 })
  }
}
