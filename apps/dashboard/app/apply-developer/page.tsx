import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { getCurrentRole, canAccessDashboard } from "@playkit/auth/server"
import { ApplyDeveloperContent } from "@/components/apply-developer-content"
import { UserNav } from "@/components/user-nav"
import Image from "next/image"
import Link from "next/link"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "成为开发者 - PlayKit.ai",
  description: "成为开发者以访问游戏管理控制台",
}

interface ApplyDeveloperPageProps {
  searchParams: Promise<{ code?: string }>
}

export default async function ApplyDeveloperPage({ 
  searchParams 
}: ApplyDeveloperPageProps) {
  const { userId } = await auth()

  if (!userId) {
    redirect("/sign-in")
  }

  const userRole = await getCurrentRole()

  // If user already has developer access, redirect to dashboard
  if (await canAccessDashboard()) {
    redirect("/dashboard")
  }

  const { code } = await searchParams

  // 读取环境变量，判断是否需要邀请码
  const requireInvitationCode = process.env.REQUIRE_INVITATION_CODE !== 'false'

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white/80 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <Link href="/" className="flex items-center">
            {/* 桌面端显示完整logo */}
            <Image
              src="/logo-full-dark.png"
              alt="PlayKit.ai"
              width={200}
              height={23}
              className="hidden md:block h-8 w-auto"
            />
            {/* 移动端显示图标logo */}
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
          <ApplyDeveloperContent code={code} requireInvitationCode={requireInvitationCode} />
        </div>
      </main>
    </div>
  )
}
