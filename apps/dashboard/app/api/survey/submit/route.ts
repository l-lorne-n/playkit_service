/**
 * 问卷提交 API
 *
 * POST: 提交问卷答案
 * - 保存到 user_survey_responses 表
 * - 更新 users 表的功能性属性
 */

import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import {
  ensureUser,
  completeSurvey,
  markSurveySkipped,
  updateUserPreferences,
} from "@/lib/database"
import type { SurveyResponsesV1 } from "@playkit/db"
import { mapSurveyToPreferences, isSurveyComplete } from "@/lib/survey/mapper"
import { captureApiError } from "@playkit/common/sentry"

interface SubmitRequest {
  action: 'submit' | 'skip'
  responses?: SurveyResponsesV1
}

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    const body: SubmitRequest = await request.json()
    const { action, responses } = body

    // 确保用户存在于 users 表
    await ensureUser(userId)

    if (action === 'skip') {
      // 跳过问卷
      const result = await markSurveySkipped(userId)
      return NextResponse.json({
        success: true,
        action: 'skipped',
        skipCount: result.skip_count,
      })
    }

    if (action === 'submit') {
      if (!responses) {
        return NextResponse.json(
          { error: "Responses are required for submit action" },
          { status: 400 }
        )
      }

      // 验证问卷是否完整
      if (!isSurveyComplete(responses)) {
        return NextResponse.json(
          { error: "Survey is incomplete. Please fill in all required fields." },
          { status: 400 }
        )
      }

      // 保存问卷答案
      const surveyResult = await completeSurvey(userId, responses)

      // 将问卷答案映射到用户偏好并更新
      const preferences = mapSurveyToPreferences(responses)
      await updateUserPreferences(userId, preferences)

      return NextResponse.json({
        success: true,
        action: 'submitted',
        surveyId: surveyResult.id,
        preferences,
      })
    }

    return NextResponse.json(
      { error: "Invalid action. Must be 'submit' or 'skip'" },
      { status: 400 }
    )
  } catch (error) {
    console.error("[SurveySubmit] Error:", error)
    await captureApiError(error, "/api/survey/submit", "POST")
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    )
  }
}
