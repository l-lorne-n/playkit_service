"use client"

import { useTranslations } from "next-intl"
import { XCircle } from "lucide-react"
import { Button } from "@playkit/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@playkit/ui/card"

type RejectedCardProps = {
  reason: string | null
  onReapply: () => void
}

export function RejectedCard({ reason, onReapply }: RejectedCardProps) {
  const t = useTranslations("dashboard.onboarding.rejected")

  return (
    <Card>
      <CardHeader className="space-y-2 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <XCircle className="h-6 w-6" aria-hidden />
        </div>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm">
          <div className="mb-1 font-medium text-red-700">{t("reasonLabel")}</div>
          <div className="text-red-900">
            {reason?.trim() || t("noReason")}
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={onReapply}>{t("reapply")}</Button>
        </div>
      </CardContent>
    </Card>
  )
}
