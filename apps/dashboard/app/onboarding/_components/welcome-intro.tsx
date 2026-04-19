"use client"

import { useTranslations } from "next-intl"
import { Button } from "@playkit/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@playkit/ui/card"
import { Bot, Boxes, CreditCard, KeySquare, Sparkles } from "lucide-react"

type WelcomeIntroProps = {
  onStart: () => void
}

const PERKS = [
  { key: "projects", icon: Boxes },
  { key: "ai", icon: Bot },
  { key: "api", icon: KeySquare },
  { key: "iap", icon: CreditCard },
] as const

export function WelcomeIntro({ onStart }: WelcomeIntroProps) {
  const t = useTranslations("dashboard.onboarding.welcomeIntro")

  return (
    <Card>
      <CardHeader className="space-y-2 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <Sparkles className="h-6 w-6" aria-hidden />
        </div>
        <CardTitle className="text-2xl">{t("title")}</CardTitle>
        <CardDescription className="mx-auto max-w-lg text-base">
          {t("description")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <ul className="grid gap-3 sm:grid-cols-2">
          {PERKS.map(({ key, icon: Icon }) => (
            <li
              key={key}
              className="flex gap-3 rounded-lg border bg-card p-4"
            >
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
                <Icon className="h-4 w-4" aria-hidden />
              </div>
              <div className="space-y-1 text-sm">
                <div className="font-medium">{t(`perks.${key}.title`)}</div>
                <div className="text-muted-foreground">
                  {t(`perks.${key}.description`)}
                </div>
              </div>
            </li>
          ))}
        </ul>

        <div className="flex flex-col items-stretch gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button size="lg" onClick={onStart}>
            {t("cta")}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
