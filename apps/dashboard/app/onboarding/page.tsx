import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { canAccessDashboard } from "@playkit/auth/server"
import { OnboardingContent } from "@/components/onboarding-content"
import { UserNav } from "@/components/user-nav"
import Image from "next/image"
import Link from "next/link"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "开始使用 - PlayKit.ai",
  description: "完成设置以开始使用 PlayKit.ai",
}

export default async function OnboardingPage() {
  const { userId } = await auth()

  if (!userId) {
    redirect("/sign-in")
  }

  if (await canAccessDashboard()) {
    redirect("/dashboard")
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white/80 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <Link href="/" className="flex items-center">
            <Image
              src="/logo-full-dark.png"
              alt="PlayKit.ai"
              width={200}
              height={23}
              className="hidden md:block h-8 w-auto"
            />
            <Image
              src="/logo-icon.png"
              alt="PlayKit.ai"
              width={32}
              height={32}
              className="md:hidden h-8 w-8"
            />
          </Link>
          <UserNav />
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="max-w-2xl mx-auto">
          <OnboardingContent />
        </div>
      </main>
    </div>
  )
}
