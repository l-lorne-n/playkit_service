"use client"

/**
 * OverviewCharts — request and spend 7-day trend cards for the Overview page.
 *
 * Extracted from overview-page-client.tsx so the chart block can evolve
 * independently (and so a future "no data" / Portal-style empty state is easy
 * to swap in). Uses Services' recharts wrappers — no Portal `ChartContainer`
 * dependency.
 */

import * as React from "react"
import { useTranslations } from "next-intl"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@playkit/ui"
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

export type RequestsTrendPoint = { date: string; requests: number }
export type SpendTrendPoint = { date: string; costUsd: number }

type OverviewChartsProps = {
  requestsTrend: RequestsTrendPoint[]
  spendTrend: SpendTrendPoint[]
  /** Hide the entire block when there is no signal at all. */
  hidden?: boolean
}

export function OverviewCharts({
  requestsTrend,
  spendTrend,
  hidden,
}: OverviewChartsProps) {
  const t = useTranslations("dashboard.overview")
  if (hidden) return null

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">{t("requests")}</CardTitle>
          <CardDescription>7d</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={requestsTrend}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--border))"
                  strokeOpacity={0.5}
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatDate}
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fontSize: 11,
                    fill: "hsl(var(--muted-foreground))",
                  }}
                />
                <YAxis hide domain={[0, "auto"]} />
                <Tooltip
                  labelFormatter={(label) => formatDate(String(label))}
                  formatter={(v) => [Number(v).toLocaleString(), t("requests")]}
                  contentStyle={{
                    fontSize: 12,
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 6,
                    background: "hsl(var(--background))",
                  }}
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
              <AreaChart data={spendTrend}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--border))"
                  strokeOpacity={0.5}
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatDate}
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fontSize: 11,
                    fill: "hsl(var(--muted-foreground))",
                  }}
                />
                <YAxis hide domain={[0, "auto"]} />
                <Tooltip
                  labelFormatter={(label) => formatDate(String(label))}
                  formatter={(v) => [`$${Number(v).toFixed(4)}`, t("spend")]}
                  contentStyle={{
                    fontSize: 12,
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 6,
                    background: "hsl(var(--background))",
                  }}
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
