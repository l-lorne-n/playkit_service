import { redirect } from "next/navigation"
import { auth } from "@clerk/nextjs/server"
import { InvitationRegisterForm } from "@/components/invitation-register-form"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "邀请码注册 - PlayKit.ai",
  description: "使用邀请码注册并获得开发者权限",
}

interface InvitationRegisterPageProps {
  searchParams: Promise<{ code?: string }>
}

export default async function InvitationRegisterPage({
  searchParams
}: InvitationRegisterPageProps) {
  const { userId } = await auth()
  const { code } = await searchParams

  // 注意：不再自动重定向已登录用户，允许他们在此页面使用邀请码
  // 已登录用户也可以在这里验证和使用邀请码

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="container mx-auto px-4 py-8">
        <div className="max-w-2xl mx-auto">
          {/* 页面标题 */}
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold text-gray-900 mb-4">邀请码注册</h1>
            <p className="text-lg text-gray-600">
              {code 
                ? "您收到了一个邀请码！使用邀请码注册可以直接获得开发者权限，无需等待审核。"
                : "如果您有邀请码，可以在此验证并注册获得相应权限。如果没有邀请码，您仍可以正常注册。"
              }
            </p>
          </div>
          
          <div className="bg-white rounded-lg shadow-md p-8">

            <InvitationRegisterForm initialCode={code} />
          </div>
        </div>
      </main>
    </div>
  )
}