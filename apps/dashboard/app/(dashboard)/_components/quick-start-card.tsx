"use client"

/**
 * QuickStartCard — onboarding shortcuts for the Overview page.
 *
 * Mirrors Portal's `game-overview.tsx` "Quick Start" card (steps SDK → docs →
 * integration) but uses Services' per-section routes (one route per section,
 * no `?view=`). Links are scope-aware via the `withScope` helper from the
 * caller — Services routes are channel-scoped via `?channel=<gameId>`.
 */

import * as React from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@playkit/ui"
import { ArrowRight, FileCode, Key, Sparkles, ScrollText } from "lucide-react"

type QuickStartCardProps = {
  /** Wrap an internal href with the current channel scope (e.g. `?channel=...`). */
  withScope: (href: string) => string
}

export function QuickStartCard({ withScope }: QuickStartCardProps) {
  const t = useTranslations("dashboard.overview")
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">
          {t("integration")}
        </CardTitle>
        <CardDescription className="text-xs">
          {t("integrationDesc")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <QuickLink
            icon={FileCode}
            label={t("downloadSdk")}
            href={withScope("/sdk")}
          />
          <QuickLink
            icon={ScrollText}
            label={t("readDocs")}
            href="https://docs.playkit.ai"
            external
          />
          <QuickLink
            icon={Key}
            label={t("viewApiKeys")}
            href={withScope("/configure/auth")}
          />
          <QuickLink
            icon={Sparkles}
            label={t("tryPlayground")}
            href={withScope("/models/text")}
          />
        </div>
      </CardContent>
    </Card>
  )
}

function QuickLink({
  icon: Icon,
  label,
  href,
  external,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  href: string
  external?: boolean
}) {
  if (external) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors hover:bg-muted"
      >
        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span>{label}</span>
        <ArrowRight className="ml-auto h-3 w-3 text-muted-foreground" />
      </a>
    )
  }
  return (
    <Link
      href={href}
      className="flex items-center gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors hover:bg-muted"
    >
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span>{label}</span>
      <ArrowRight className="ml-auto h-3 w-3 text-muted-foreground" />
    </Link>
  )
}
