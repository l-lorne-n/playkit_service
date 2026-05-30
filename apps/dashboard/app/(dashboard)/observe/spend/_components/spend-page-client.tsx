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
  CartesianGrid,
  Cell,
  LineChart,
  Line,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts"
import {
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
} from "@playkit/ui"
import {
  DataTable,
  type DataTableColumn,
} from "@playkit/console/components"
import { useAction } from "@playkit/console/hooks"
import {
  Download,
  DollarSign,
  Hash,
  LineChart as LineChartIcon,
  PieChart as PieChartIcon,
  Layers,
} from "lucide-react"
import { ChannelPicker } from "../../../monetize/_lib/no-channel"
import type {
  SpendBundle,
  SpendByModelRow,
  SpendByProviderRow,
  SpendRange,
} from "../_types"
import { exportSpendCsvAction } from "../_actions"

const RANGES: SpendRange[] = ["24h", "7d", "30d", "90d"]

// Chart palette cycles through --chart-1..5 which are defined globally.
const CHART_COLORS = [
  "hsl(var(--chart-1))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
]

type Props = {
  bundle: SpendBundle
  channels: { id: string; name: string; channelType: string | null }[]
}

export function SpendPageClient({ bundle, channels }: Props) {
  const t = useTranslations("dashboard.observe.spend")
  const tShell = useTranslations("dashboard.shell.sidebar")
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const locale = useLocale()

  useScrollToHash()

  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    const group = tShell("observe.spend")
    const parentPath = [tShell("group.observe"), tShell("observe.spend")]
    const mk = (
      slug: string,
      label: string,
      keywords: string[],
    ): PaletteItem => ({
      id: `nav:/observe/spend#${slug}`,
      label,
      group,
      parentPath,
      kind: "navigate",
      keywords,
      onSelect: () => router.push(`/observe/spend#${slug}`),
    })
    return [
      mk("channel-picker", "Channel picker", [
        "channel",
        "picker",
        "渠道",
        "游戏",
      ]),
      mk("range-picker", "Date range", [
        "range",
        "date",
        "日期",
        "区间",
      ]),
      mk("csv-export", "Export CSV", ["csv", "export", "导出"]),
      mk("cost-cards", "Cost summary", [
        "cost",
        "spend",
        "支出",
        "成本",
        "花费",
      ]),
      mk("timeline-chart", "Timeline chart", [
        "timeline",
        "trend",
        "趋势",
        "时间线",
      ]),
      mk("breakdown", "Model and provider breakdown", [
        "breakdown",
        "model breakdown",
        "明细",
        "细分",
      ]),
    ]
  }, [router, tShell])

  // palette registration: surface Spend sub-sections in Cmd+K
  useCommandPaletteExtras("observe-spend", paletteItems)

  const setRange = React.useCallback(
    (next: SpendRange) => {
      const qs = new URLSearchParams(params.toString())
      qs.set("range", next)
      router.replace(`${pathname}?${qs.toString()}`, { scroll: false })
    },
    [params, pathname, router],
  )

  const { run: runExport, isPending: exportPending } = useAction(
    exportSpendCsvAction,
    {
      errorToast: true,
      onSuccess: (data) => {
        try {
          const blob = new Blob([data.csv], { type: "text/csv;charset=utf-8" })
          const url = URL.createObjectURL(blob)
          const a = document.createElement("a")
          a.href = url
          a.download = data.filename
          document.body.appendChild(a)
          a.click()
          document.body.removeChild(a)
          URL.revokeObjectURL(url)
        } catch (err) {
          console.error("[SPEND] CSV download failed", err)
        }
      },
    },
  )

  const formatDay = React.useCallback(
    (date: string) => {
      const d = new Date(date)
      return d.toLocaleDateString(locale, { month: "numeric", day: "numeric" })
    },
    [locale],
  )

  const dailyConfig: ChartConfig = React.useMemo(
    () => ({
      costUsd: {
        label: t("charts.costUsd"),
        color: "hsl(var(--chart-1))",
      },
      requests: {
        label: t("charts.requests"),
        color: "hsl(var(--chart-2))",
      },
    }),
    [t],
  )

  const providerConfig: ChartConfig = React.useMemo(() => {
    const cfg: ChartConfig = {}
    bundle.byProvider.forEach((p, idx) => {
      cfg[p.provider] = {
        label: p.provider,
        color: CHART_COLORS[idx % CHART_COLORS.length],
      }
    })
    return cfg
  }, [bundle.byProvider])

  const columns: DataTableColumn<SpendByModelRow>[] = [
    {
      key: "model",
      header: t("table.model"),
      cell: (row: SpendByModelRow) => (
        <div className="flex flex-col">
          <span className="font-medium">{row.modelName}</span>
          <span className="text-xs text-muted-foreground">{row.provider}</span>
        </div>
      ),
    },
    {
      key: "requests",
      header: t("table.requests"),
      align: "right",
      width: "120px",
      cell: (row: SpendByModelRow) => row.requests.toLocaleString(),
    },
    {
      key: "tokens",
      header: t("table.tokens"),
      align: "right",
      width: "140px",
      cell: (row: SpendByModelRow) => row.tokens.toLocaleString(),
    },
    {
      key: "cost",
      header: t("table.cost"),
      align: "right",
      width: "140px",
      cell: (row: SpendByModelRow) => (
        <span className="font-mono">${row.costUsd.toFixed(4)}</span>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <div id="channel-picker">
        <ChannelPicker channels={channels} currentChannelId={bundle.channelId} />
      </div>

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
        <Button
          id="csv-export"
          size="sm"
          variant="outline"
          disabled={exportPending || bundle.byModel.length === 0}
          onClick={() =>
            void runExport({
              channelId: bundle.channelId,
              range: bundle.range,
            })
          }
        >
          <Download className="mr-2 h-4 w-4" />
          {t("export")}
        </Button>
      </div>

      {/* Totals */}
      <div
        id="cost-cards"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <DollarSign className="h-4 w-4" />
              {t("totals.cost")}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-semibold">
              ${bundle.totals.totalCostUsd.toFixed(4)}
            </div>
            <div className="text-xs text-muted-foreground">
              ≈ ¥{bundle.totals.totalCostCny.toFixed(2)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <Hash className="h-4 w-4" />
              {t("totals.requests")}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-semibold">
              {bundle.totals.totalRequests.toLocaleString()}
            </div>
            <div className="text-xs text-muted-foreground">
              {t("totals.tokens")}: {bundle.totals.totalTokens.toLocaleString()}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <Layers className="h-4 w-4" />
              {t("totals.models")}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-semibold">
              {bundle.byModel.length.toLocaleString()}
            </div>
            <div className="text-xs text-muted-foreground">
              {t("totals.providers")}: {bundle.byProvider.length}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Daily chart */}
      <Card id="timeline-chart">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <LineChartIcon className="h-4 w-4" />
            {t("charts.dailyTitle")}
          </CardTitle>
          <CardDescription>{t("charts.dailyDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {bundle.daily.every((d) => d.costUsd === 0 && d.requests === 0) ? (
            <EmptyChart t={t} />
          ) : (
            <ChartContainer config={dailyConfig} className="h-60 w-full">
              <LineChart data={bundle.daily}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--border))"
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatDay}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  interval="preserveStartEnd"
                  minTickGap={30}
                />
                <YAxis
                  yAxisId="cost"
                  axisLine={false}
                  tickLine={false}
                  width={48}
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  tickFormatter={(v) => `$${Number(v).toFixed(2)}`}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      labelFormatter={(label) => formatDay(String(label))}
                      formatter={(value, name) => {
                        if (name === "costUsd")
                          return [`$${Number(value).toFixed(4)}`, t("charts.costUsd")]
                        return [String(value), name]
                      }}
                    />
                  }
                />
                <Line
                  yAxisId="cost"
                  type="monotone"
                  dataKey="costUsd"
                  stroke="hsl(var(--chart-1))"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      <div id="breakdown" className="grid gap-3 lg:grid-cols-[2fr_1fr]">
        {/* By model table */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="h-4 w-4" />
              {t("byModel.title")}
            </CardTitle>
            <CardDescription>{t("byModel.description")}</CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              columns={columns}
              rows={bundle.byModel}
              rowKey={(r: SpendByModelRow) => `${r.provider}:${r.modelName}`}
              emptyTitle={t("byModel.empty")}
            />
          </CardContent>
        </Card>

        {/* By provider pie */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <PieChartIcon className="h-4 w-4" />
              {t("byProvider.title")}
            </CardTitle>
            <CardDescription>{t("byProvider.description")}</CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            {bundle.byProvider.length === 0 ? (
              <EmptyChart t={t} />
            ) : (
              <>
                <ChartContainer config={providerConfig} className="h-60 w-full">
                  <PieChart>
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          formatter={(value) =>
                            `$${Number(value).toFixed(4)}`
                          }
                        />
                      }
                    />
                    <Pie
                      data={bundle.byProvider}
                      dataKey="costUsd"
                      nameKey="provider"
                      innerRadius={40}
                      outerRadius={80}
                      paddingAngle={2}
                    >
                      {bundle.byProvider.map((_, idx) => (
                        <Cell
                          key={idx}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                  </PieChart>
                </ChartContainer>
                <div className="mt-3 space-y-1 text-xs">
                  {bundle.byProvider.map((p: SpendByProviderRow, idx) => (
                    <div
                      key={p.provider}
                      className="flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            background:
                              CHART_COLORS[idx % CHART_COLORS.length],
                          }}
                        />
                        <span className="truncate">{p.provider}</span>
                      </div>
                      <span className="font-mono text-muted-foreground">
                        ${p.costUsd.toFixed(4)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function EmptyChart({ t }: { t: (key: string) => string }) {
  return (
    <div className="flex h-40 items-center justify-center text-xs text-muted-foreground">
      {t("charts.empty")}
    </div>
  )
}
