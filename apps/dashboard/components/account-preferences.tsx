"use client"

import { useTranslations } from "next-intl"
import { Globe } from "lucide-react"
import { LanguageSwitcher } from "@/components/language-switcher"

/**
 * Account preferences embedded as a custom page inside the Clerk account modal
 * (`<UserButton.UserProfilePage>`). This is the "利用好 Clerk 托管部件" move:
 * instead of a standalone `/settings` route, our app-level preferences
 * (interface language) live as an extra tab alongside Clerk's built-in
 * 账户 / 安全 pages. Rendered within the same React tree as the rest of the
 * dashboard, so the next-intl provider context still applies.
 */
export function AccountPreferences() {
  const t = useTranslations("dashboard.settings")
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-base font-semibold text-foreground">{t("title")}</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">{t("description")}</p>
      </div>
      <div className="space-y-2 border-t pt-4">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Globe className="h-4 w-4" />
          {t("language.title")}
        </div>
        <p className="text-sm text-muted-foreground">{t("language.description")}</p>
        <LanguageSwitcher />
      </div>
    </div>
  )
}
