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
  Button,
} from "@playkit/ui"
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  Area,
  AreaChart,
} from "recharts"
import { Check, Copy, ArrowRight } from "lucide-react"
import {
  PxCode,
  PxKey,
  PxSparkles,
  PxScroll,
} from "@/components/icons/pixel-icons"
import { buildScopeUrl, parseScope } from "@/lib/dashboard/scope"
import type { OverviewBundle } from "../_types"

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
    bundle.requests24h > 0
      ? (bundle.errors24h / bundle.requests24h) * 100
      : 0

  const hasData = bundle.requests24h > 0 || bundle.costUsd30d > 0

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          label={t("requests")}
          value={bundle.requests24h.toLocaleString()}
          sub="24h"
        />
        <KpiCard
          label={t("errors")}
          value={errorRate > 0 ? `${errorRate.toFixed(1)}%` : "0%"}
          sub={`${bundle.errors24h} ${t("errors").toLowerCase()}`}
          variant={errorRate > 5 ? "destructive" : errorRate > 1 ? "warning" : "default"}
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

      {/* Charts */}
      {hasData ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">{t("requests")}</CardTitle>
              <CardDescription>7d</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={bundle.requestsTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" strokeOpacity={0.5} vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickFormatter={formatDate}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                    />
                    <YAxis hide domain={[0, "auto"]} />
                    <Tooltip
                      labelFormatter={(label) => formatDate(String(label))}
                      formatter={(v) => [Number(v).toLocaleString(), t("requests")]}
                      contentStyle={{ fontSize: 12, border: "1px solid hsl(var(--border))", borderRadius: 6, background: "hsl(var(--background))" }}
                    />
                    <Area
                      type="monotone"
                      dataKey="requests"
                      stroke="hsl(var(--primary))"
                      fill="hsl(var(--primary) / 0.1)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">{t("spend")}</CardTitle>
              <CardDescription>7d</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={bundle.spendTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" strokeOpacity={0.5} vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickFormatter={formatDate}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                    />
                    <YAxis hide domain={[0, "auto"]} />
                    <Tooltip
                      labelFormatter={(label) => formatDate(String(label))}
                      formatter={(v) => [`$${Number(v).toFixed(4)}`, t("spend")]}
                      contentStyle={{ fontSize: 12, border: "1px solid hsl(var(--border))", borderRadius: 6, background: "hsl(var(--background))" }}
                    />
                    <Area
                      type="monotone"
                      dataKey="costUsd"
                      stroke="hsl(142, 76%, 36%)"
                      fill="hsl(142, 76%, 36%, 0.1)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Bottom row: Top Models / Recent Logs / Quick Start */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Top Models */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">{t("model")}</CardTitle>
              <Link href={withScope("/observe/spend")} className="text-xs text-muted-foreground hover:text-foreground">
                {t("viewAll")} <ArrowRight className="ml-0.5 inline h-3 w-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {bundle.topModels.length > 0 ? (
              <div className="space-y-2">
                {bundle.topModels.map((m) => (
                  <div key={m.modelName} className="flex items-center justify-between text-sm">
                    <span className="truncate font-mono text-xs">{m.modelName}</span>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span>{m.requests.toLocaleString()}</span>
                      <span className="w-16 text-right">${m.costUsd.toFixed(4)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">{t("noData")}</p>
            )}
          </CardContent>
        </Card>

        {/* Recent Logs */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">{t("recentLogs")}</CardTitle>
              <Link href={withScope("/observe/logs")} className="text-xs text-muted-foreground hover:text-foreground">
                {t("viewAll")} <ArrowRight className="ml-0.5 inline h-3 w-3" />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {bundle.recentLogs.length > 0 ? (
              <div className="space-y-2">
                {bundle.recentLogs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between text-sm">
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
              <p className="py-6 text-center text-sm text-muted-foreground">{t("noLogs")}</p>
            )}
          </CardContent>
        </Card>

        {/* Quick Start */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">{t("integration")}</CardTitle>
            <CardDescription className="text-xs">{t("integrationDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <QuickLink icon={PxCode} label={t("downloadSdk")} href={withScope("/sdk")} />
              <QuickLink icon={PxScroll} label={t("readDocs")} href="https://docs.playkit.ai" external />
              <QuickLink icon={PxKey} label={t("viewApiKeys")} href={withScope("/configure/auth")} />
              <QuickLink icon={PxSparkles} label={t("tryPlayground")} href={withScope("/ai")} />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Channel Info */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-4 py-4">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{t("gameId")}</span>
            <button
              onClick={handleCopyId}
              className="flex items-center gap-1.5 rounded border bg-muted/50 px-2 py-1 font-mono text-xs transition-colors hover:bg-muted"
            >
              <code>{bundle.channelId}</code>
              {copied ? (
                <Check className="h-3 w-3 text-green-600" />
              ) : (
                <Copy className="h-3 w-3 text-muted-foreground" />
              )}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{t("billing")}</span>
            <Badge variant="outline" className="text-xs">
              {bundle.billingTo === "player" ? t("playerPays") : t("developerPays")}
            </Badge>
          </div>
          {bundle.channelType ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">{t("channelType")}</span>
              <Badge variant="secondary" className="text-xs">{bundle.channelType}</Badge>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{t("createdAt")}</span>
            <span className="text-xs">{formatDate(bundle.createdAt)}</span>
          </div>
        </CardContent>
      </Card>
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
          className={`mt-1 font-pixel text-2xl font-bold tracking-tight ${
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
  const props = external ? { target: "_blank", rel: "noopener noreferrer" } : {}
  const Comp = external ? "a" : Link
  return (
    <Comp
      href={href}
      className="flex items-center gap-2.5 rounded-md border px-3 py-2 text-sm transition-colors hover:bg-muted"
      {...(props as any)}
    >
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span>{label}</span>
      <ArrowRight className="ml-auto h-3 w-3 text-muted-foreground" />
    </Comp>
  )
}

function formatDate(d: string) {
  try {
    return new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric" })
  } catch {
    return d
  }
}

function formatTime(d: string) {
  try {
    return new Date(d).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
  } catch {
    return d
  }
}
