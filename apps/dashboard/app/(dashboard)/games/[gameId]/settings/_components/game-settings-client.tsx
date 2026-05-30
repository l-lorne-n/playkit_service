"use client"

import * as React from "react"
import { useTranslations, useLocale } from "next-intl"
import { Copy, Check } from "lucide-react"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@playkit/ui"
import { formatDbTimestamp } from "@/lib/date-utils"

interface GameSettingsClientProps {
  game: {
    id: string
    name: string
    description: string | null
    createdAt: string
  }
}

/**
 * Dedicated game settings page (title-scoped). Restores the basic-info card
 * that was dropped in d1d4df9 as a standalone page. Read-only for now —
 * editing game info and the Steam/moderation toggles already live under
 * Configure; this page is the game's identity at a glance.
 */
export function GameSettingsClient({ game }: GameSettingsClientProps) {
  const t = useTranslations("dashboard.gameSettings")
  const locale = useLocale()
  const [copied, setCopied] = React.useState(false)

  const copyId = React.useCallback(() => {
    void navigator.clipboard?.writeText(game.id)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }, [game.id])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight lg:text-2xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("description", { game: game.name })}
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="text-base lg:text-lg">{t("basicInfo")}</CardTitle>
          <CardDescription className="text-sm">
            {t("description", { game: game.name })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="divide-y rounded-lg border">
            <Field label={t("name")} value={game.name} />
            <div className="flex items-center justify-between gap-3 px-3 py-2.5">
              <dt className="text-sm text-muted-foreground">{t("gameId")}</dt>
              <dd className="flex min-w-0 items-center gap-2">
                <code className="truncate font-mono text-xs">{game.id}</code>
                <button
                  type="button"
                  onClick={copyId}
                  title={t("gameId")}
                  aria-label={t("gameId")}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </dd>
            </div>
            {game.description && (
              <Field label={t("gameDescription")} value={game.description} />
            )}
            <Field
              label={t("createdAt")}
              value={formatDbTimestamp(game.createdAt, locale)}
            />
          </dl>
        </CardContent>
      </Card>
    </div>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right text-sm font-medium">{value}</dd>
    </div>
  )
}
