/**
 * 问卷状态 API
 *
 * GET: 获取当前用户的问卷完成状态
 */

import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getSurveyStatus, ensureUser } from "@/lib/database"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    // 确保用户存在于 users 表
    try {
      await ensureUser(userId)
    } catch (error) {
      console.error(`[SurveyStatus] Failed to ensure user ${userId}:`, error)
      // 继续处理，因为可能是 users 表还未创建
    }

    const status = await getSurveyStatus(userId)

    return NextResponse.json({
      success: true,
      status: {
        hasResponse: status.hasResponse,
        isComplete: status.isComplete,
        skipCount: status.skipCount,
        version: status.version,
        // 是否需要显示问卷弹窗（未完成当前版本即显示）
        shouldShowSurvey: !status.isComplete,
      }
    })
  } catch (error) {
    console.error("[SurveyStatus] Error:", error)
    await captureApiError(error, "/api/survey/status", "GET")
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    )
  }
}
