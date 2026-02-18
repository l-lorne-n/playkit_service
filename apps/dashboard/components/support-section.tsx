"use client"

import { SupportCenter } from "@/components/support/support-center"
import { SectionHeader } from "@playkit/ui/section-header"
import { useTranslations } from "next-intl"

export function SupportSection() {
  const t = useTranslations("dashboard.support")

  return (
    <div className="space-y-6">
      <SectionHeader title={t("title")} subtitle={t("subtitle")} />
      <SupportCenter />
    </div>
  )
}
