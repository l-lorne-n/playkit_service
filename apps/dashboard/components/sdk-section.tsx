"use client"

import { SDKDownloadSectionNew } from "@/components/sdk-download-section-new"
import { SectionHeader } from "@playkit/ui/section-header"
import { useTranslations } from "next-intl"

export function SDKSection() {
  const t = useTranslations("dashboard.sdk")

  return (
    <div className="space-y-6">
      <SectionHeader title={t("title")} subtitle={t("subtitle")} />
      <SDKDownloadSectionNew />
    </div>
  )
}
