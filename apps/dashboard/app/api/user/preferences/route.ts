/**
 * 用户偏好设置 API
 *
 * GET: 获取用户偏好（带缓存）
 * PUT: 更新用户偏好引擎
 */

import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { ensureUser, getUserPreferredEngine, setUserPreferredEngine } from "@/lib/database"
import { captureApiError } from "@playkit/common/sentry"

// 有效的引擎选项
const VALID_ENGINES = ['unity', 'godot', 'unreal', 'javascript'] as const
type ValidEngine = typeof VALID_ENGINES[number]

/**
 * GET - 获取用户偏好引擎
 * 响应头包含缓存控制，客户端可缓存 5 分钟
 */
export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    // 确保用户存在
    await ensureUser(userId)

    const preferredEngine = await getUserPreferredEngine(userId)

    const response = NextResponse.json({
      success: true,
      preferredEngine,
    })

    // 设置缓存头：客户端缓存 5 分钟，允许 stale-while-revalidate
    response.headers.set('Cache-Control', 'private, max-age=300, stale-while-revalidate=60')

    return response
  } catch (error) {
    console.error("[UserPreferences] GET Error:", error)
    await captureApiError(error, "/api/user/preferences", "GET")
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    )
  }
}

/**
 * PUT - 更新用户偏好引擎
 */
export async function PUT(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { preferredEngine } = body

    // 验证引擎值
    if (!preferredEngine || !VALID_ENGINES.includes(preferredEngine as ValidEngine)) {
      return NextResponse.json(
        { error: `Invalid engine. Must be one of: ${VALID_ENGINES.join(', ')}` },
        { status: 400 }
      )
    }

    // 确保用户存在
    await ensureUser(userId)

    // 更新偏好
    const user = await setUserPreferredEngine(userId, preferredEngine)

    if (!user) {
      return NextResponse.json(
        { error: "Failed to update preferences" },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      preferredEngine: user.preferred_engine,
    })
  } catch (error) {
    console.error("[UserPreferences] PUT Error:", error)
    await captureApiError(error, "/api/user/preferences", "PUT")
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    )
  }
}
