"use client"

import { WalletDashboard } from "@/components/wallet-dashboard"
import { SectionHeader } from "@playkit/ui/section-header"
import { useTranslations } from "next-intl"
import { useAuth } from "@clerk/nextjs"

export function WalletSection() {
  const t = useTranslations("dashboard.wallet")
  const { orgId } = useAuth()

  // 检查是否为组织钱包
  const isOrganization = !!orgId

  return (
    <div className="space-y-6">
      <SectionHeader
        title={isOrganization ? t("orgTitle") : t("title")}
        subtitle={isOrganization ? t("orgSubtitle") : t("subtitle")}
      />
      <WalletDashboard />
    </div>
  )
}
