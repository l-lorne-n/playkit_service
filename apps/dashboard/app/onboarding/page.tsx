import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { auth } from "@clerk/nextjs/server"
import { canAccessDashboard } from "@playkit/auth/server"
import { OnboardingSurvey } from "./_components/onboarding-survey"

export const metadata: Metadata = { title: "Get started · PlayKit.ai" }
export const dynamic = "force-dynamic"

/**
 * Developer onboarding. Reached when a `player` lands on any `(dashboard)`
 * route (see `requireDashboardAccess`). Two quick questions, then the client
 * calls `/api/onboarding/complete`, which promotes them to `developer`.
 */
export default async function OnboardingPage() {
  const { userId } = await auth()
  if (!userId) {
    redirect(
      process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL ??
        "https://authenticator.playkit.ai/sign-in",
    )
  }

  // Already a developer (or higher) — nothing to onboard, go straight in.
  if (await canAccessDashboard()) {
    redirect("/")
  }

  return <OnboardingSurvey />
}
