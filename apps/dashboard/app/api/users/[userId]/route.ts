import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { createClerkClient } from "@clerk/nextjs/server"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
})

export async function GET(request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  try {
    const { userId: currentUserId } = await auth()
    if (!currentUserId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    const { userId: targetUserId } = await params
    if (targetUserId === "system") {
      // Corrected from params.userID
      return NextResponse.json({
        user: {
          // Wrap in 'user' object to match expected structure
          id: targetUserId,
          email: "system@example.com", // Corrected from 'system'
          first_name: "系统", // Mapped to first_name
          last_name: "自动化", // Mapped to last_name
          image_url: "/placeholder-user.jpg", // Added image_url for system
        },
      })
    }

    try {
      const user = await clerkClient.users.getUser(targetUserId)

      return NextResponse.json({
        user: {
          // Wrap in 'user' object
          id: user.id,
          email: user.emailAddresses?.[0]?.emailAddress || null,
          first_name: user.firstName, // Mapped to first_name
          last_name: user.lastName, // Mapped to last_name
          image_url: user.imageUrl, // Mapped to image_url
        },
      })
    } catch (clerkError: any) {
      // 如果用户不存在或无法获取，返回基本信息
      if (clerkError.status === 404) {
        return NextResponse.json({
          user: {
            // Wrap in 'user' object
            id: targetUserId,
            email: null,
            first_name: null,
            last_name: null,
            image_url: null,
          },
          notFound: true,
        })
      }
      throw clerkError
    }
  } catch (error) {
    console.error("[SERVER] Failed to fetch user info:", error)
    await captureApiError(error, "/api/users/[userId]", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_FETCH_USER_INFO), code: ERROR_CODES.FAILED_TO_FETCH_USER_INFO }, { status: 500 })
  }
}
