import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { auth } from "@clerk/nextjs/server"
import { getSurveyStatus } from "@playkit/db"
import { OnboardingSurvey } from "./_components/onboarding-survey"

export const metadata: Metadata = { title: "Get started · PlayKit.ai" }
export const dynamic = "force-dynamic"

/**
 * Optional first-run survey (occupation + engine preference). No longer a
 * promotion gate — every authenticated user already has dashboard access. If
 * the survey is already complete, skip straight to the dashboard.
 */
export default async function OnboardingPage() {
  const { userId } = await auth()
  if (!userId) {
    redirect(
      process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL ??
        "https://authenticator.playkit.ai/sign-in",
    )
  }

  const status = await getSurveyStatus(userId).catch(() => null)
  if (status?.isComplete) {
    redirect("/")
  }

  return <OnboardingSurvey />
}
