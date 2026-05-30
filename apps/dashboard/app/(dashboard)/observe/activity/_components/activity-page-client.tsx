"use client"

import * as React from "react"
import { useTranslations, useLocale } from "next-intl"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "@/components/dashboard-shell/command-palette"
import { useScrollToHash } from "@/components/dashboard-shell/use-scroll-to-hash"
import {
  BarChart,
  Bar,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
  cn,
} from "@playkit/ui"
import { Activity, AlertTriangle, Hash, LineChart as LineChartIcon, Server, Users } from "lucide-react"
import { ChannelPicker } from "../../../monetize/_lib/no-channel"
import type {
  ActivityBundle,
  ActivityRange,
} from "../_types"

const RANGES: ActivityRange[] = ["1h", "24h", "7d", "30d"]

type Props = {
  bundle: ActivityBundle
  channels: { id: string; name: string; channelType: string | null }[]
}

export function ActivityPageClient({ bundle, channels }: Props) {
  const t = useTranslations("dashboard.observe.activity")
  const tShell = useTranslations("dashboard.shell.sidebar")
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const locale = useLocale()

  useScrollToHash()

  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    const group = tShell("observe.activity")
    const parentPath = [tShell("group.observe"), tShell("observe.activity")]
    const mk = (
      slug: string,
      label: string,
      keywords: string[],
    ): PaletteItem => ({
      id: `nav:/observe/activity#${slug}`,
      label,
      group,
      parentPath,
      kind: "navigate",
      keywords,
      onSelect: () => router.push(`/observe/activity#${slug}`),
    })
    return [
      mk("range-picker", "Time range", [
        "range",
        "24h",
        "7d",
        "区间",
        "范围",
      ]),
      mk("chart", "Activity chart", [
        "activity",
        "chart",
        "活动",
        "图表",
      ]),
    ]
  }, [router, tShell])

  // palette registration: surface Activity sub-sections in Cmd+K
  useCommandPaletteExtras("observe-activity", paletteItems)

  const setRange = React.useCallback(
    (next: ActivityRange) => {
      const qs = new URLSearchParams(params.toString())
      qs.set("range", next)
      router.replace(`${pathname}?${qs.toString()}`, { scroll: false })
    },
    [params, pathname, router],
  )

  const formatTime = React.useCallback(
    (iso: string) => {
      const d = new Date(iso)
      if (bundle.range === "1h" || bundle.range === "24h") {
        return d.toLocaleTimeString(locale, {
          hour: "2-digit",
          minute: "2-digit",
        })
      }
      return d.toLocaleDateString(locale, {
        month: "numeric",
        day: "numeric",
      })
    },
    [bundle.range, locale],
  )

  const seriesConfig: ChartConfig = React.useMemo(
    () => ({
      requests: {
        label: t("charts.requests"),
        color: "hsl(var(--chart-1))",
      },
      errors: {
        label: t("charts.errors"),
        color: "hsl(var(--chart-4))",
      },
      users: {
        label: t("charts.users"),
        color: "hsl(var(--chart-2))",
      },
    }),
    [t],
  )

  return (
    <div className="space-y-4">
      <ChannelPicker channels={channels} currentChannelId={bundle.channelId} />

      {/* Top toolbar: time range chips + totals */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div id="range-picker" className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">
            {t("rangeLabel")}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {RANGES.map((r) => (
              <Button
                key={r}
                size="sm"
                variant={bundle.range === r ? "default" : "outline"}
                aria-pressed={bundle.range === r}
                className="h-7 px-3 text-xs"
                onClick={() => setRange(r)}
              >
                {t(`ranges.${r}`)}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {/* Totals cards — mobile-first: 1 col on <sm, 2 on sm+, 4 on lg+ */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TotalCard
          icon={<Users className="h-4 w-4" />}
          label={t("totals.activeUsers")}
          value={bundle.totals.activeUsers.toLocaleString()}
        />
        <TotalCard
          icon={<Users className="h-4 w-4" />}
          label={t("totals.mau")}
          value={bundle.totals.monthlyActiveUsers.toLocaleString()}
        />
        <TotalCard
          icon={<Activity className="h-4 w-4" />}
          label={t("totals.requests")}
          value={bundle.totals.requests.toLocaleString()}
        />
        <TotalCard
          icon={<AlertTriangle className="h-4 w-4" />}
          label={t("totals.errors")}
          value={bundle.totals.errors.toLocaleString()}
          emphasis={bundle.totals.errors > 0}
        />
      </div>

      {/* Main chart: DAU trend */}
      <Card id="chart">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <LineChartIcon className="h-4 w-4" />
            {t("charts.dauTitle")}
          </CardTitle>
          <CardDescription>{t("charts.dauDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {bundle.dauSeries.length === 0 ? (
            <EmptyChart t={t} />
          ) : (
            <ChartContainer config={seriesConfig} className="h-64 w-full">
                <LineChart data={bundle.dauSeries}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="hsl(var(--border))"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tickFormatter={formatTime}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    width={32}
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        labelFormatter={(label) => formatTime(String(label))}
                      />
                    }
                  />
                  <Line
                    type="monotone"
                    dataKey="users"
                    stroke="hsl(var(--chart-2))"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      {/* Secondary chart: requests per bucket */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4" />
            {t("charts.requestsTitle")}
          </CardTitle>
          <CardDescription>
            {t("charts.requestsDescription", { range: t(`ranges.${bundle.range}`) })}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {bundle.series.length === 0 ? (
            <EmptyChart t={t} />
          ) : (
            <ChartContainer config={seriesConfig} className="h-56 w-full">
                <BarChart data={bundle.series}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="hsl(var(--border))"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="timestamp"
                    tickFormatter={formatTime}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                    interval="preserveStartEnd"
                    minTickGap={40}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    width={32}
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  />
                  <ChartTooltip
                    content={
                      <ChartTooltipContent
                        labelFormatter={(label) => formatTime(String(label))}
                      />
                    }
                  />
                  <Bar dataKey="requests" fill="hsl(var(--chart-1))" />
                </BarChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      {/* Top cards */}
      <div className="grid gap-3 lg:grid-cols-3">
        <TopCard
          icon={<Users className="h-4 w-4" />}
          title={t("top.players")}
          emptyLabel={t("top.empty")}
          rows={bundle.topPlayers.map((p) => ({
            id: p.userId,
            primary: shortId(p.userId),
            secondary: `${p.requests.toLocaleString()} · $${p.costUsd.toFixed(2)}`,
          }))}
        />
        <TopCard
          icon={<Server className="h-4 w-4" />}
          title={t("top.models")}
          emptyLabel={t("top.empty")}
          rows={bundle.topModels.map((m) => ({
            id: m.modelName,
            primary: m.modelName,
            secondary: `${m.requests.toLocaleString()} · $${m.costUsd.toFixed(2)}`,
          }))}
        />
        <TopCard
          icon={<Hash className="h-4 w-4" />}
          title={t("top.endpoints")}
          emptyLabel={t("top.empty")}
          rows={bundle.topEndpoints.map((e) => ({
            id: e.action,
            primary: e.action,
            secondary: e.requests.toLocaleString(),
          }))}
        />
      </div>
    </div>
  )
}

function TotalCard({
  icon,
  label,
  value,
  emphasis,
}: {
  icon: React.ReactNode
  label: string
  value: string
  emphasis?: boolean
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 py-4">
        <div
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground",
            emphasis && "bg-destructive/10 text-destructive",
          )}
        >
          {icon}
        </div>
        <div className="space-y-0.5">
          <div className="text-xs text-muted-foreground">{label}</div>
          <div className="text-lg font-semibold">{value}</div>
        </div>
      </CardContent>
    </Card>
  )
}

type TopRow = { id: string; primary: string; secondary: string }

function TopCard({
  icon,
  title,
  rows,
  emptyLabel,
}: {
  icon: React.ReactNode
  title: string
  rows: TopRow[]
  emptyLabel: string
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          {icon}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1.5 pt-0 text-sm">
        {rows.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground">
            {emptyLabel}
          </div>
        ) : (
          rows.map((r, i) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 rounded px-2 py-1.5 hover:bg-muted/40"
            >
              <div className="flex items-center gap-2 overflow-hidden">
                <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                  {i + 1}
                </Badge>
                <span className="truncate font-medium">{r.primary}</span>
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">
                {r.secondary}
              </span>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}

function EmptyChart({ t }: { t: (key: string) => string }) {
  return (
    <div className="flex h-40 items-center justify-center text-xs text-muted-foreground">
      {t("charts.empty")}
    </div>
  )
}

function shortId(id: string): string {
  if (id.length <= 14) return id
  return `${id.slice(0, 8)}…${id.slice(-4)}`
}

