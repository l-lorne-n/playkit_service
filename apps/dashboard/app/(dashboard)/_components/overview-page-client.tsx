"use client"

import { useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Badge,
} from "@playkit/ui"
import { Check, Copy, ArrowRight } from "lucide-react"
import { buildScopeUrl, parseScope } from "@/lib/dashboard/scope"
import { ChannelPicker } from "../monetize/_lib/no-channel"
import type { OverviewBundle } from "../_types"
import { GiftsBanner } from "./gifts-banner"
import { OverviewCharts } from "./overview-charts"
import { QuickStartCard } from "./quick-start-card"

interface Props {
  bundle: OverviewBundle
}

export function OverviewPageClient({ bundle }: Props) {
  const t = useTranslations("dashboard.overview")
  const searchParams = useSearchParams()
  const scope = parseScope(searchParams ?? new URLSearchParams())
  const withScope = (href: string) => buildScopeUrl(href, scope)

  const [copied, setCopied] = useState(false)

  const handleCopyId = async () => {
    await navigator.clipboard.writeText(bundle.channelId)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const errorRate =
    bundle.requests24h > 0 ? (bundle.errors24h / bundle.requests24h) * 100 : 0

  const hasData = bundle.requests24h > 0 || bundle.costUsd30d > 0

  return (
    <div className="space-y-6">
      {/* 可领取礼包横幅：有未领取礼包时置顶提示 */}
      <GiftsBanner gifts={bundle.availableGifts} />

      {/* Channel context bar — consistent with /observe/activity & /observe/spend */}
      <ChannelPicker
        channels={bundle.channels}
        currentChannelId={bundle.channelId}
      />

      {/* Channel info card (Portal-style prominent header) */}
      <Card>
        <CardHeader className="pb-3">
          <div className="space-y-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
              <CardTitle className="min-w-0 max-w-full break-words text-lg font-semibold">
                {bundle.channelName}
              </CardTitle>

              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="text-xs">
                  {bundle.billingTo === "player"
                    ? t("playerPays")
                    : t("developerPays")}
                </Badge>
                {bundle.channelType ? (
                  <Badge variant="secondary" className="text-xs">
                    {bundle.channelType}
                  </Badge>
                ) : null}
              </div>
            </div>
            <CardDescription className="text-xs">
              {t("createdAt")} · {formatDate(bundle.createdAt)}
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {/* Stack label above the UUID button on its own row. Size the
              button to its content (w-fit) so the copy icon sits right next
              to the UUID instead of being pushed to the far card edge on
              wide screens, while max-w-full keeps it inside the container so
              break-all can still wrap a 36-char UUID on narrow viewports. */}
          <div className="space-y-1.5">
            <span className="block text-xs text-muted-foreground">
              {t("gameId")}
            </span>
            <button
              onClick={handleCopyId}
              title={t("clickToCopy")}
              className="flex w-fit max-w-full items-start gap-1.5 rounded border bg-muted/50 px-2 py-1 text-left font-mono text-xs transition-colors hover:bg-muted"
            >
              <code className="min-w-0 break-all">{bundle.channelId}</code>
              {copied ? (
                <Check className="mt-0.5 h-3 w-3 shrink-0 text-green-600" />
              ) : (
                <Copy className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
              )}
            </button>
          </div>
        </CardContent>
      </Card>

      {/* KPI Cards — mobile-first: stack on <sm, 2-col on sm+, 4-col on lg+ */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        <KpiCard
          label={t("requests")}
          value={bundle.requests24h.toLocaleString()}
          sub="24h"
        />
        <KpiCard
          label={t("errors")}
          value={errorRate > 0 ? `${errorRate.toFixed(1)}%` : "0%"}
          sub={`${bundle.errors24h} ${t("errors").toLowerCase()}`}
          variant={
            errorRate > 5
              ? "destructive"
              : errorRate > 1
                ? "warning"
                : "default"
          }
        />
        <KpiCard
          label={t("analytics")}
          value={bundle.activeUsers24h.toLocaleString()}
          sub={`DAU · MAU ${bundle.mau.toLocaleString()}`}
        />
        <KpiCard
          label={t("spend")}
          value={`$${bundle.costUsd30d.toFixed(2)}`}
          sub="30d"
        />
      </div>

      {/* Charts — extracted to dedicated component */}
      <OverviewCharts
        requestsTrend={bundle.requestsTrend}
        spendTrend={bundle.spendTrend}
        hidden={!hasData}
      />

      {/* Bottom row: Top Models / Recent Logs / Quick Start — mobile-first */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Top Models */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">{t("model")}</CardTitle>
              <Link
                href={withScope("/observe/spend")}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                {t("viewAll")} <ArrowRight className="ml-0.5 inline h-3 w-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {bundle.topModels.length > 0 ? (
              <div className="space-y-2">
                {bundle.topModels.map((m) => (
                  <div
                    key={m.modelName}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="truncate font-mono text-xs">
                      {m.modelName}
                    </span>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span>{m.requests.toLocaleString()}</span>
                      <span className="w-16 text-right">
                        ${m.costUsd.toFixed(4)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t("noData")}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Recent Logs */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">
                {t("recentLogs")}
              </CardTitle>
              <Link
                href={withScope("/observe/logs")}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                {t("viewAll")} <ArrowRight className="ml-0.5 inline h-3 w-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {bundle.recentLogs.length > 0 ? (
              <div className="space-y-2">
                {bundle.recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between text-sm"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        {log.modelName}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>${log.costUsd.toFixed(4)}</span>
                      <span>{formatTime(log.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t("noLogs")}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Quick Start — extracted to dedicated component */}
        <QuickStartCard withScope={withScope} />
      </div>
    </div>
  )
}

function KpiCard({
  label,
  value,
  sub,
  variant = "default",
}: {
  label: string
  value: string
  sub: string
  variant?: "default" | "warning" | "destructive"
}) {
  return (
    <Card>
      <CardContent className="pt-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p
          className={`mt-1 text-2xl font-bold tracking-tight tabular-nums ${
            variant === "destructive"
              ? "text-destructive"
              : variant === "warning"
                ? "text-yellow-600"
                : "text-foreground"
          }`}
        >
          {value}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
      </CardContent>
    </Card>
  )
}

function formatDate(d: string) {
  try {
    return new Date(d).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    })
  } catch {
    return d
  }
}

function formatTime(d: string) {
  try {
    return new Date(d).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    })
  } catch {
    return d
  }
}
