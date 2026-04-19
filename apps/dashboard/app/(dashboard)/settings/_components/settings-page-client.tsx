"use client"

import * as React from "react"
import { useTranslations, useLocale } from "next-intl"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@playkit/ui"
import { Check, Copy, Settings } from "lucide-react"
import { ChannelPicker } from "../../configure/_lib/no-channel"
import { formatDbTimestamp } from "@/lib/date-utils"
import type { SettingsBundle } from "../_types"

type Props = {
  bundle: SettingsBundle
  channels: { id: string; name: string; channelType: string | null }[]
}

export function SettingsPageClient({ bundle, channels }: Props) {
  const t = useTranslations("dashboard.settings")

  return (
    <div className="space-y-4">
      <ChannelPicker channels={channels} currentChannelId={bundle.channelId} />

      <Card>
        <CardHeader className="pb-3 lg:pb-4">
          <CardTitle className="flex items-center gap-2 text-base lg:text-lg">
            <Settings className="h-5 w-5" />
            {t("basicInfo")}
          </CardTitle>
          <CardDescription className="text-sm lg:text-base">
            {t("basicInfoDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* Game Name */}
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                {t("gameName")}
              </label>
              <div className="mt-1 rounded border bg-muted/30 p-2 text-sm">
                {bundle.gameName}
              </div>
            </div>

            {/* Game ID */}
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                {t("gameId")}
              </label>
              <div className="mt-1 flex items-center gap-2">
                <code className="flex-1 truncate rounded border bg-muted/30 p-2 text-sm">
                  {bundle.gameId}
                </code>
                <CopyButton text={bundle.gameId} label={t("copyId")} />
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                {t("gameDescription")}
              </label>
              <div className="mt-1 rounded border bg-muted/30 p-2 text-sm text-muted-foreground">
                {bundle.description || t("noDescription")}
              </div>
            </div>

            {/* Created At */}
            <div>
              <label className="text-sm font-medium text-muted-foreground">
                {t("createdAt")}
              </label>
              <div className="mt-1 rounded border bg-muted/30 p-2 text-sm">
                <FormattedDate timestamp={bundle.createdAt} />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Inline CopyButton                                                  */
/* ------------------------------------------------------------------ */

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = React.useState(false)
  const t = useTranslations("dashboard.settings")

  const handleCopy = React.useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Fallback noop
    }
  }, [text])

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex h-9 w-9 items-center justify-center rounded-md border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      title={copied ? t("copied") : label}
    >
      {copied ? (
        <Check className="h-4 w-4 text-green-500" />
      ) : (
        <Copy className="h-4 w-4" />
      )}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/*  Date display (uses locale)                                         */
/* ------------------------------------------------------------------ */

function FormattedDate({ timestamp }: { timestamp: string }) {
  const locale = useLocale()
  const formatted = formatDbTimestamp(timestamp, locale)
  return <>{formatted ?? timestamp}</>
}
