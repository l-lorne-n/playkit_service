"use client"

import { useTranslations } from "next-intl"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@playkit/ui"
import { Globe, UserRound } from "lucide-react"
import { LanguageSwitcher } from "@/components/language-switcher"

export function SettingsPageClient() {
  const t = useTranslations("dashboard.settings")

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight lg:text-2xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("description")}</p>
      </div>

      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="flex items-center gap-2 text-base lg:text-lg">
            <Globe className="h-5 w-5" />
            {t("language.title")}
          </CardTitle>
          <CardDescription className="text-sm">
            {t("language.description")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LanguageSwitcher />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="flex items-center gap-2 text-base lg:text-lg">
            <UserRound className="h-5 w-5" />
            {t("profile.title")}
          </CardTitle>
          <CardDescription className="text-sm">
            {t("profile.description")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">{t("profile.hint")}</p>
        </CardContent>
      </Card>
    </div>
  )
}
