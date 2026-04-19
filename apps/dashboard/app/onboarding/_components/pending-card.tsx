"use client"

import { useFormatter, useTranslations } from "next-intl"
import { Clock } from "lucide-react"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@playkit/ui/card"

type PendingCardProps = {
  submittedAt: string | null
  reviewEtaHours: number
}

export function PendingCard({ submittedAt, reviewEtaHours }: PendingCardProps) {
  const t = useTranslations("dashboard.onboarding.pending")
  const format = useFormatter()

  const submittedAtDate = submittedAt ? new Date(submittedAt) : null

  return (
    <Card>
      <CardHeader className="space-y-2 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <Clock className="h-6 w-6" aria-hidden />
        </div>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <dl className="grid gap-3 rounded-lg border bg-muted/40 p-4 text-sm sm:grid-cols-2">
          <div className="space-y-1">
            <dt className="text-muted-foreground">{t("submittedAt")}</dt>
            <dd className="font-medium">
              {submittedAtDate
                ? format.dateTime(submittedAtDate, {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })
                : t("unknown")}
            </dd>
          </div>
          <div className="space-y-1">
            <dt className="text-muted-foreground">{t("eta")}</dt>
            <dd className="font-medium">
              {t("etaValue", { hours: reviewEtaHours })}
            </dd>
          </div>
        </dl>
        <p className="text-sm text-muted-foreground">{t("hint")}</p>
      </CardContent>
    </Card>
  )
}
