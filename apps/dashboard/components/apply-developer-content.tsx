"use client"

import { DeveloperApplicationForm } from "@/components/developer-application-form"
import { InvitationCodeRouting } from "@/components/invitation-code-routing"
import { EduEmailDetector } from "@/components/edu-email-detector"

interface ApplyDeveloperContentProps {
  code?: string
  requireInvitationCode?: boolean
}

export function ApplyDeveloperContent({ code, requireInvitationCode = true }: ApplyDeveloperContentProps) {
  return (
    <>
      {/* 教育邮箱检测组件 */}
      <EduEmailDetector />

      {/* 页面标题 */}
      <div className="text-center mb-8">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">成为开发者</h1>
        <p className="text-lg text-gray-600">
          要访问游戏管理控制台和创建 PlayKit.ai 服务，您需要成为开发者
        </p>
      </div>

      {/* 如果有邀请码，显示邀请码流程 */}
      {code ? (
        <div className="bg-white rounded-lg shadow-md p-8">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">使用邀请码获得权限</h2>
            <p className="text-gray-600">
              您使用了邀请码！验证成功后可直接获得开发者权限，无需等待审核。
            </p>
          </div>
          <DeveloperApplicationForm initialInvitationCode={code} />
        </div>
      ) : (
        /* 没有邀请码时显示分流选择 */
        <InvitationCodeRouting requireInvitationCode={requireInvitationCode} />
      )}
    </>
  )
}
