/**
 * 开发者引导完成 API
 *
 * POST: 保存引导问卷答案，并把 player 无条件提升为 developer。
 * - 写入 user_survey_responses 表（completeSurvey）
 * - 同步 users 表的功能性偏好（updateUserPreferences）
 * - 提升 Clerk publicMetadata.role 为 developer（幂等，不会降级更高角色）
 * - 确保开发者计费账户存在（createDeveloperAccount）
 *
 * 客户端在收到 success 后需刷新 Clerk 会话令牌（getToken({ skipCache: true })）
 * 再硬跳转到 dashboard，否则旧的 session JWT 仍带着 role=player 会被网关弹回。
 */

import { auth, clerkClient } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { ensureUser, completeSurvey, updateUserPreferences, createDeveloperAccount, getDeveloperAccount, recordSystemEvent } from "@playkit/db"
import type { SurveyResponsesV1 } from "@playkit/db"
import { mapSurveyToPreferences, isSurveyComplete } from "@/lib/survey/mapper"
import { captureApiError } from "@playkit/common/sentry"

const DEVELOPER_OR_ABOVE = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
]

export async function POST(request: Request) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const responses = (body as { responses?: SurveyResponsesV1 }).responses

    if (!responses || !isSurveyComplete(responses)) {
      return NextResponse.json(
        { error: "Survey is incomplete. Please answer the required questions." },
        { status: 400 },
      )
    }

    // 1) Persist the survey answers + map functional preferences.
    await ensureUser(userId)
    const surveyResult = await completeSurvey(userId, responses)
    await updateUserPreferences(userId, mapSurveyToPreferences(responses))

    // 2) Promote player → developer. Idempotent: never downgrades a higher role.
    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const currentRole =
      (user.publicMetadata?.role as string | undefined) ?? "player"

    let promoted = false
    if (!DEVELOPER_OR_ABOVE.includes(currentRole)) {
      await client.users.updateUser(userId, {
        publicMetadata: { ...user.publicMetadata, role: "developer" },
      })
      promoted = true
    }

    // 3) Ensure the developer billing account (unified wallet) exists.
    const existingAccount = await getDeveloperAccount(userId)
    if (!existingAccount) {
      await createDeveloperAccount(userId)
    }

    // 4) 记录系统事件：用户经 onboarding 自助升级为 developer（任何 player 均可，非员工操作）
    if (promoted) {
      await recordSystemEvent({
        eventType: "developer_self_upgrade",
        subjectUserId: userId,
        targetType: "user",
        targetId: userId,
        details: { role: "developer", source: "onboarding", from: currentRole },
      })
    }

    return NextResponse.json({ success: true, promoted })
  } catch (error) {
    console.error("[OnboardingComplete] Error:", error)
    await captureApiError(error, "/api/onboarding/complete", "POST")
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    )
  }
}
