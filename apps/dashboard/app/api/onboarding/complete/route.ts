/**
 * Onboarding survey completion API.
 *
 * POST: persist the optional first-run survey answers. This NO LONGER changes
 * the user's role — every authenticated user already has dashboard access, so
 * there is no player→developer promotion and no client session-refresh dance.
 * - writes user_survey_responses (completeSurvey)
 * - syncs functional preferences on the users table (updateUserPreferences)
 * - ensures the unified wallet exists (createDeveloperAccount, idempotent)
 */

import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import {
  ensureUser,
  completeSurvey,
  updateUserPreferences,
  createDeveloperAccount,
  getDeveloperAccount,
  recordSystemEvent,
} from "@playkit/db"
import type { SurveyResponsesV1 } from "@playkit/db"
import { mapSurveyToPreferences, isSurveyComplete } from "@/lib/survey/mapper"
import { captureApiError } from "@playkit/common/sentry"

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

    // Persist the survey answers + map functional preferences.
    await ensureUser(userId)
    await completeSurvey(userId, responses)
    await updateUserPreferences(userId, mapSurveyToPreferences(responses))

    // Ensure the unified wallet exists (idempotent). No role promotion.
    const existingAccount = await getDeveloperAccount(userId)
    if (!existingAccount) {
      await createDeveloperAccount(userId)
    }

    await recordSystemEvent({
      eventType: "onboarding_survey_completed",
      subjectUserId: userId,
      targetType: "user",
      targetId: userId,
      details: { source: "onboarding" },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[OnboardingComplete] Error:", error)
    await captureApiError(error, "/api/onboarding/complete", "POST")
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 },
    )
  }
}
