"use client"

import { useTranslations } from "next-intl"
import { Card, CardContent } from "@playkit/ui"
import { Hammer } from "lucide-react"

export function ComingSoon({ label }: { label?: string }) {
  const t = useTranslations("dashboard.placeholder")
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
        <Hammer className="h-8 w-8 text-muted-foreground" />
        <div className="text-base font-medium">{label ?? t("comingSoon")}</div>
        <p className="max-w-md text-sm text-muted-foreground">{t("comingSoonHint")}</p>
      </CardContent>
    </Card>
  )
}
