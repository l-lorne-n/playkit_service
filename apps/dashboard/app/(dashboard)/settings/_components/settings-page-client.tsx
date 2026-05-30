"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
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
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "@/components/dashboard-shell/command-palette"
import { useScrollToHash } from "@/components/dashboard-shell/use-scroll-to-hash"

export function SettingsPageClient() {
  const t = useTranslations("dashboard.settings")
  const tShell = useTranslations("dashboard.shell.sidebar")
  const router = useRouter()

  useScrollToHash()

  // palette registration: surface Settings sub-sections in Cmd+K
  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    const group = tShell("account.settings")
    const parentPath = [tShell("group.account"), tShell("account.settings")]
    const mk = (
      slug: string,
      label: string,
      keywords: string[],
    ): PaletteItem => ({
      id: `nav:/settings#${slug}`,
      label,
      group,
      parentPath,
      kind: "navigate",
      keywords,
      onSelect: () => router.push(`/settings#${slug}`),
    })
    return [
      mk("language", "Language", [
        "language",
        "locale",
        "i18n",
        "语言",
        "区域",
      ]),
      mk("profile", "Profile", [
        "profile",
        "account",
        "用户",
        "资料",
        "账户",
      ]),
    ]
  }, [router, tShell])

  useCommandPaletteExtras("account-settings", paletteItems)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight lg:text-2xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("description")}</p>
      </div>

      <Card id="language">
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

      <Card id="profile">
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
