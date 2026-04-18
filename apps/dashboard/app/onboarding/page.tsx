import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import Image from "next/image"
import Link from "next/link"
import type { Metadata } from "next"
import { canAccessDashboard } from "@playkit/auth/server"
import { UserNav } from "@/components/user-nav"
import { loadOnboardingSnapshot } from "./_loaders"
import { OnboardingFlow } from "./_components/onboarding-flow"

export const metadata: Metadata = {
  title: "Become a Developer · PlayKit.ai",
  description: "Apply to upgrade your PlayKit account to developer access.",
}

export default async function OnboardingPage() {
  const { userId } = await auth()

  if (!userId) {
    redirect("/sign-in")
  }

  // If the user already has developer access, there's nothing to apply for.
  if (await canAccessDashboard()) {
    redirect("/")
  }

  const snapshot = await loadOnboardingSnapshot()

  // Belt-and-suspenders: if Clerk metadata says approved but the session
  // hasn't picked up the role yet, forward the user through the dashboard
  // root so the normal role-gate takes over.
  if (snapshot.status === "approved") {
    redirect("/")
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white/80 backdrop-blur-sm">
        <div className="container mx-auto flex items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center">
            <Image
              src="/logo-full-dark.png"
              alt="PlayKit.ai"
              width={200}
              height={23}
              className="hidden h-8 w-auto md:block"
            />
            <Image
              src="/logo-icon.png"
              alt="PlayKit.ai"
              width={32}
              height={32}
              className="h-8 w-8 md:hidden"
            />
          </Link>
          <UserNav />
        </div>
      </header>

      <main className="container mx-auto px-4 py-10">
        <OnboardingFlow snapshot={snapshot} />
      </main>
    </div>
  )
}
