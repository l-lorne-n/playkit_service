"use client"

import { useState, useEffect, useCallback } from "react"
import { useTranslations, useLocale } from "next-intl"
import { Badge } from "@playkit/ui"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@playkit/ui/chart"
import { LineChart, Line, XAxis, CartesianGrid } from "recharts"
import { cn } from "@/lib/utils"
import { formatDbTimestamp, formatRelativeTime, formatDbDate } from "@/lib/date-utils"
import {
  Check,
  Copy,
  ChevronRight,
  Download,
  BookOpen,
  Key,
  FlaskConical,
  Zap,
} from "lucide-react"

// ============================================================
// Types
// ============================================================

interface Game {
  id: string
  name: string
  description?: string | null
  discount_rate?: number
  billing_to?: "player" | "developer"
  billing_mode?: "on_demand" | "iap" | "free"
  channel_type?: string
  is_suspended?: boolean
  created_at: string
}

interface GameOverviewProps {
  game: Game
  onViewChange?: (view: string) => void
}

interface ActivityData {
  timestamp: string
  spend: number
  errors: number
  requestsByModel: Record<string, number>
}

interface LogEntry {
  id: string
  action: string
  details: any
  created_at: string
}

// ============================================================
// Constants
// ============================================================

const MODEL_COLORS = [
  "hsl(259, 100%, 65%)",
  "hsl(32, 98%, 83%)",
  "hsl(221, 83%, 53%)",
  "hsl(142, 76%, 36%)",
  "hsl(48, 96%, 53%)",
  "hsl(343, 75%, 59%)",
]

const CHANNEL_COLORS: Record<string, string> = {
  standalone: "bg-orange-500",
  steam_release: "bg-blue-600",
  steam_demo: "bg-blue-400",
  steam_playtest: "bg-blue-300",
  ios: "bg-gray-800",
  android: "bg-green-600",
  xbox: "bg-green-500",
  playstation: "bg-blue-700",
  nintendo: "bg-red-500",
  epic: "bg-gray-700",
}

const CHANNEL_LABELS: Record<string, string> = {
  standalone: "Standalone",
  steam_release: "Steam Release",
  steam_demo: "Steam Demo",
  steam_playtest: "Steam Playtest",
  ios: "iOS",
  android: "Android",
  xbox: "Xbox",
  playstation: "PlayStation",
  nintendo: "Nintendo",
  epic: "Epic",
}

// ============================================================
// Component
// ============================================================

export function GameOverview({ game, onViewChange }: GameOverviewProps) {
  const t = useTranslations("dashboard.overview")
  const locale = useLocale()
  const isZhCN = locale === "zh-CN"

  // --- Copy to clipboard ---
  const [copied, setCopied] = useState(false)
  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(game.id)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (error) {
      console.error("Failed to copy:", error)
    }
  }

  // --- Activity data ---
  const [activityData, setActivityData] = useState<ActivityData[]>([])
  const [models, setModels] = useState<string[]>([])
  const [totals, setTotals] = useState({ requests: 0, spend: 0, errors: 0 })
  const [activityLoading, setActivityLoading] = useState(true)

  const fetchActivity = useCallback(async () => {
    try {
      const res = await fetch(`/api/games/${game.id}/activity?range=7d`)
      if (!res.ok) throw new Error("Failed to fetch")
      const result = await res.json()
      setActivityData(result.data || [])
      setModels(result.models || [])
      setTotals(result.totals || { requests: 0, spend: 0, errors: 0 })
    } catch {
      // Silently fail — show empty state
    } finally {
      setActivityLoading(false)
    }
  }, [game.id])

  // --- Logs data ---
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [logsLoading, setLogsLoading] = useState(true)

  const fetchLogs = useCallback(async () => {
    try {
      const res = await fetch(`/api/games/${game.id}/logs`)
      if (!res.ok) throw new Error("Failed to fetch")
      const result = await res.json()
      setLogs((result.logs || []).slice(0, 4))
    } catch {
      // Silently fail
    } finally {
      setLogsLoading(false)
    }
  }, [game.id])

  // --- Polling with visibility awareness ---
  useEffect(() => {
    fetchActivity()
    fetchLogs()

    let interval: ReturnType<typeof setInterval> | null = null

    const startPolling = () => {
      if (!interval && !document.hidden) {
        interval = setInterval(() => {
          fetchActivity()
          fetchLogs()
        }, 60000)
      }
    }

    const stopPolling = () => {
      if (interval) {
        clearInterval(interval)
        interval = null
      }
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopPolling()
      } else {
        fetchActivity()
        fetchLogs()
        startPolling()
      }
    }

    startPolling()
    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      stopPolling()
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [fetchActivity, fetchLogs])

  // --- Chart config ---
  const chartConfig = models.reduce(
    (acc, model, index) => ({
      ...acc,
      [model]: {
        label: model,
        color: MODEL_COLORS[index % MODEL_COLORS.length],
      },
    }),
    {} as Record<string, { label: string; color: string }>
  )

  const chartData = activityData.map((row) => ({
    ...row,
    ...row.requestsByModel,
  }))

  const hasActivityData = activityData.some(
    (row) =>
      row.spend > 0 ||
      row.errors > 0 ||
      Object.values(row.requestsByModel).some((c) => c > 0)
  )

  const formatXAxis = (timestamp: string) => {
    const date = new Date(timestamp)
    const now = new Date()
    const diffHours = (now.getTime() - date.getTime()) / (1000 * 60 * 60)

    if (diffHours < 24) {
      return date.toLocaleString(isZhCN ? "zh-CN" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
      })
    }
    return date.toLocaleDateString(isZhCN ? "zh-CN" : "en-US", {
      month: "short",
      day: "numeric",
    })
  }

  const formatTooltipLabel = (timestamp: string) => {
    const date = new Date(timestamp)
    return date.toLocaleString(isZhCN ? "zh-CN" : "en-US", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  // --- Log helpers ---
  const isErrorAction = (action: string) =>
    action.includes("error") || action.includes("blocked")

  const getModelFromLog = (log: LogEntry) =>
    log.details?.request?.client_model ||
    log.details?.model ||
    "-"

  // --- Channel info helpers ---
  const channelType = game.channel_type || "standalone"
  const channelLabel = CHANNEL_LABELS[channelType] || channelType
  const channelColor = CHANNEL_COLORS[channelType] || "bg-gray-500"

  const billingLabel = (() => {
    if (game.billing_to === "player") return t("playerPays")
    if (game.billing_to === "developer") return t("developerPays")
    if (game.billing_mode === "on_demand") return t("onDemand")
    if (game.billing_mode === "iap") return t("iap")
    if (game.billing_mode === "free") return t("free")
    return t("onDemand")
  })()

  // ============================================================
  // Render
  // ============================================================

  return (
    <div className="max-w-[1400px]">
      {/* ============ ROW 1: Usage + Integration ============ */}
      <div className="border grid grid-cols-1 lg:grid-cols-[1fr_360px]">
        {/* ---- LEFT: Usage ---- */}
        <div>
          {/* Section Header */}
          <div className="flex items-center justify-between px-6 py-4">
            <div>
              <h3 className="font-pixel text-[15px]">{t("usage")}</h3>
              <p className="text-[13px] text-muted-foreground mt-0.5">
                {t("usageDesc")}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => onViewChange?.("data")}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-[13px] font-medium border bg-background text-muted-foreground hover:bg-fill-quaternary transition-colors cursor-pointer"
              >
                {t("analytics")}
              </button>
              <button
                onClick={() => onViewChange?.("logs")}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-[13px] font-medium border bg-background text-muted-foreground hover:bg-fill-quaternary transition-colors cursor-pointer"
              >
                {t("logs")}
              </button>
            </div>
          </div>

          {/* Stats Strip */}
          <div className="px-6 pb-5 grid grid-cols-4 gap-4">
            <div>
              <div className="font-pixel text-[22px]">
                {totals.requests.toLocaleString()}
              </div>
              <div className="text-[13px] text-muted-foreground mt-0.5">
                {t("requests")}
              </div>
            </div>
            <div>
              <div className="font-pixel text-[22px]">
                ${totals.spend.toFixed(2)}
              </div>
              <div className="text-[13px] text-muted-foreground mt-0.5">
                {t("spend")}
              </div>
            </div>
            <div>
              <div className="font-pixel text-[22px]">
                {totals.errors.toLocaleString()}
              </div>
              <div className="text-[13px] text-muted-foreground mt-0.5">
                {t("errors")}
              </div>
            </div>
            <div>
              <div className="font-pixel text-[22px]">-</div>
              <div className="text-[13px] text-muted-foreground mt-0.5">
                {t("avgLatency")}
              </div>
            </div>
          </div>

          {/* Chart */}
          <div className="px-6 pb-6">
            {activityLoading ? (
              <div className="h-[180px] border border-border/50 bg-fill-tertiary animate-pulse" />
            ) : hasActivityData ? (
              <>
                <ChartContainer config={chartConfig} className="h-[180px] w-full">
                  <LineChart
                    data={chartData}
                    margin={{ top: 5, right: 5, bottom: 5, left: 5 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="hsl(var(--border))"
                      strokeOpacity={0.5}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="timestamp"
                      tickFormatter={formatXAxis}
                      axisLine={false}
                      tickLine={false}
                      tick={{
                        fontSize: 11,
                        fill: "hsl(var(--muted-foreground))",
                      }}
                      interval="preserveStartEnd"
                      minTickGap={50}
                    />
                    <ChartTooltip
                      content={
                        <ChartTooltipContent
                          labelFormatter={formatTooltipLabel}
                        />
                      }
                    />
                    {models.map((modelName, index) => (
                      <Line
                        key={modelName}
                        type="monotone"
                        dataKey={modelName}
                        stroke={MODEL_COLORS[index % MODEL_COLORS.length]}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 4 }}
                      />
                    ))}
                  </LineChart>
                </ChartContainer>
                {/* Legend */}
                <div className="flex gap-5 mt-3 text-[12px] text-muted-foreground">
                  {models.map((model, i) => (
                    <span key={model} className="flex items-center gap-1.5">
                      <span
                        className="w-3 h-[2px] inline-block"
                        style={{
                          backgroundColor:
                            MODEL_COLORS[i % MODEL_COLORS.length],
                        }}
                      />
                      <span>{model}</span>
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <div
                className="h-[180px] border border-border/50 flex items-center justify-center"
                style={{
                  backgroundImage:
                    "linear-gradient(hsl(var(--muted)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--muted)) 1px, transparent 1px)",
                  backgroundSize: "40px 30px",
                }}
              >
                <div className="text-center">
                  <p className="text-sm text-muted-foreground">{t("noData")}</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">
                    {t("noDataDesc")}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ---- RIGHT: Integration ---- */}
        <div className="border-t lg:border-t-0 lg:border-l">
          <div className="px-6 pt-5 pb-4">
            <div className="w-9 h-9 bg-gradient-to-br from-indigo-50 to-blue-50 flex items-center justify-center mb-3">
              <Zap className="size-5 text-indigo-600" />
            </div>
            <h3 className="font-pixel text-[15px]">{t("integration")}</h3>
            <p className="text-[13px] text-muted-foreground mt-1 leading-relaxed">
              {t("integrationDesc")}
            </p>
          </div>
          <div className="border-t">
            <button
              onClick={() => onViewChange?.("sdk")}
              className="flex items-center gap-3 w-full px-6 py-3 text-left border-b hover:bg-fill-quaternary transition-colors"
            >
              <Download className="size-4 text-muted-foreground shrink-0" />
              <span className="flex-1 text-sm">{t("downloadSdk")}</span>
              <ChevronRight className="size-4 text-muted-foreground/40" />
            </button>
            <a
              href="https://docs.playkit.ai"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 w-full px-6 py-3 text-left border-b hover:bg-fill-quaternary transition-colors"
            >
              <BookOpen className="size-4 text-muted-foreground shrink-0" />
              <span className="flex-1 text-sm">{t("readDocs")}</span>
              <ChevronRight className="size-4 text-muted-foreground/40" />
            </a>
            <button
              onClick={() => onViewChange?.("tokens")}
              className="flex items-center gap-3 w-full px-6 py-3 text-left border-b hover:bg-fill-quaternary transition-colors"
            >
              <Key className="size-4 text-muted-foreground shrink-0" />
              <span className="flex-1 text-sm">{t("viewApiKeys")}</span>
              <ChevronRight className="size-4 text-muted-foreground/40" />
            </button>
            <button
              onClick={() => onViewChange?.("playground")}
              className="flex items-center gap-3 w-full px-6 py-3 text-left hover:bg-fill-quaternary transition-colors"
            >
              <FlaskConical className="size-4 text-muted-foreground shrink-0" />
              <span className="flex-1 text-sm">{t("tryPlayground")}</span>
              <ChevronRight className="size-4 text-muted-foreground/40" />
            </button>
          </div>
        </div>
      </div>

      {/* ============ ROW 2: Recent Logs + Channel ============ */}
      <div className="border border-t-0 grid grid-cols-1 lg:grid-cols-[1fr_360px]">
        {/* ---- LEFT: Recent Logs ---- */}
        <div>
          <div className="flex items-center justify-between px-6 py-4 border-t lg:border-t-0">
            <div>
              <h3 className="font-pixel text-[15px]">{t("recentLogs")}</h3>
              <p className="text-[13px] text-muted-foreground mt-0.5">
                {t("recentLogsDesc")}
              </p>
            </div>
            <button
              onClick={() => onViewChange?.("logs")}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-[13px] font-medium border bg-background text-muted-foreground hover:bg-fill-quaternary transition-colors cursor-pointer"
            >
              {t("viewAll")} ›
            </button>
          </div>
          <div className="px-6 pb-5">
            {logsLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-10 bg-fill-tertiary animate-pulse"
                  />
                ))}
              </div>
            ) : logs.length === 0 ? (
              <div
                className="h-[200px] border border-border/50 flex items-center justify-center"
                style={{
                  backgroundImage:
                    "linear-gradient(hsl(var(--muted)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--muted)) 1px, transparent 1px)",
                  backgroundSize: "40px 30px",
                }}
              >
                <div className="text-center">
                  <p className="text-sm text-muted-foreground">
                    {t("noLogs")}
                  </p>
                  <p className="text-xs text-muted-foreground/60 mt-1">
                    {t("noLogsDesc")}
                  </p>
                </div>
              </div>
            ) : (
              <div>
                {/* Table header */}
                <div className="grid grid-cols-[120px_1fr_90px] gap-4 px-3 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider border-b">
                  <span>{t("time")}</span>
                  <span>{t("model")}</span>
                  <span>{t("status")}</span>
                </div>
                {/* Table rows */}
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className="grid grid-cols-[120px_1fr_90px] gap-4 px-3 py-2.5 text-sm border-b last:border-b-0 hover:bg-fill-quaternary transition-colors"
                  >
                    <span className="font-mono text-[12px] text-muted-foreground">
                      {formatRelativeTime(
                        log.created_at,
                        isZhCN ? "zh-CN" : "en-US"
                      )}
                    </span>
                    <span>
                      <span className="inline-flex px-2 py-0.5 text-[11px] font-medium bg-purple-50 text-purple-700 border border-purple-200">
                        {getModelFromLog(log)}
                      </span>
                    </span>
                    <span>
                      {isErrorAction(log.action) ? (
                        <span className="inline-flex px-2 py-0.5 text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                          {t("error")}
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 text-[11px] font-semibold bg-green-50 text-green-700 border border-green-200">
                          {t("success")}
                        </span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ---- RIGHT: Channel ---- */}
        <div className="border-t lg:border-t-0 lg:border-l">
          <div className="px-6 pt-5 pb-5">
            <h3 className="font-pixel text-[15px] mb-4">{t("channel")}</h3>
            <div className="space-y-3 text-sm">
              {/* Channel Type */}
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {t("channelType")}
                </span>
                <span className="font-medium flex items-center gap-2">
                  <span
                    className={cn("w-2 h-2 inline-block", channelColor)}
                  />
                  {channelLabel}
                </span>
              </div>

              {/* Game ID */}
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">{t("gameId")}</span>
                <button
                  onClick={handleCopyId}
                  className="font-mono text-xs bg-fill-tertiary px-2 py-1 border hover:bg-fill-quaternary transition-colors cursor-pointer flex items-center gap-1.5"
                  title={t("clickToCopy")}
                >
                  <code>{game.id}</code>
                  {copied ? (
                    <Check className="size-3 text-green-600" />
                  ) : (
                    <Copy className="size-3 text-muted-foreground" />
                  )}
                </button>
              </div>

              {/* Created */}
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("createdAt")}</span>
                <span>
                  {formatDbDate(
                    game.created_at,
                    isZhCN ? "zh-CN" : "en-US"
                  )}
                </span>
              </div>

              {/* Billing */}
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("billing")}</span>
                <span className="flex items-center gap-1.5">
                  <Badge
                    variant={
                      game.billing_to === "player" ? "secondary" : "outline"
                    }
                    className="text-[11px]"
                  >
                    {billingLabel}
                  </Badge>
                </span>
              </div>

              {/* Status */}
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {t("statusLabel")}
                </span>
                <span className="flex items-center gap-2">
                  {game.is_suspended ? (
                    <>
                      <span className="w-1.5 h-1.5 bg-red-500 inline-block" />
                      {t("suspended")}
                    </>
                  ) : (
                    <>
                      <span className="w-1.5 h-1.5 bg-green-500 inline-block animate-pulse" />
                      {t("running")}
                    </>
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
