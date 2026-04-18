import { auth, currentUser } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import type { Metadata } from "next"
import { canAccessDashboard } from "@playkit/auth/server"
import { loadOnboardingSnapshot } from "@/app/onboarding/_loaders"
import { PlayerWelcome } from "./_components/player-welcome"

export const metadata: Metadata = {
  title: "Welcome · PlayKit.ai",
  description: "Your PlayKit player home — play, earn, and upgrade to developer.",
}

export default async function PlayerWelcomePage() {
  const { userId } = await auth()
  if (!userId) {
    redirect("/sign-in")
  }

  // Developers and above belong on the studio dashboard, not the player home.
  if (await canAccessDashboard()) {
    redirect("/")
  }

  const [user, snapshot] = await Promise.all([
    currentUser(),
    loadOnboardingSnapshot(),
  ])

  return (
    <PlayerWelcome
      user={{
        fullName: user?.fullName ?? null,
        email: user?.emailAddresses[0]?.emailAddress ?? null,
        imageUrl: user?.imageUrl ?? null,
      }}
      snapshot={snapshot}
    />
  )
}
