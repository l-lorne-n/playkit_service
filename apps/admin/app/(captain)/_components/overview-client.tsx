"use client"

import Link from "next/link"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SimpleCounter,
} from "@playkit/ui"
import {
  Activity,
  ArrowRight,
  Gamepad2,
  Gift,
  Users,
  type LucideIcon,
} from "lucide-react"
import { formatRelativeTime } from "@/lib/date-utils"
import { actionLabel, targetLabel } from "@/lib/admin-action-labels"
import { UserChip } from "@/components/shared/user-chip"
import { OrgChip } from "@/components/shared/org-chip"
import type { AdminOverview } from "../_loaders"

type CardColor = "blue" | "green" | "sky" | "orange"

const COLOR_CLASSES: Record<CardColor, { bg: string; text: string; number: string }> = {
  blue: { bg: "bg-blue-100 dark:bg-blue-950", text: "text-blue-600 dark:text-blue-400", number: "text-blue-600 dark:text-blue-400" },
  green: { bg: "bg-green-100 dark:bg-green-950", text: "text-green-600 dark:text-green-400", number: "text-green-600 dark:text-green-400" },
  sky: { bg: "bg-sky-100 dark:bg-sky-950", text: "text-sky-600 dark:text-sky-400", number: "text-sky-600 dark:text-sky-400" },
  orange: { bg: "bg-orange-100 dark:bg-orange-950", text: "text-orange-600 dark:text-orange-400", number: "text-orange-600 dark:text-orange-400" },
}

const formatApiCalls = (val: number) => {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`
  return val.toString()
}

export function OverviewClient({ overview }: { overview: AdminOverview }) {
  const { stats, recentActions, actors } = overview

  const cards: {
    title: string
    value: number
    icon: LucideIcon
    description: string
    color: CardColor
    format?: (v: number) => string
  }[] = [
    { title: "总用户数", value: Math.max(0, stats.totalUsers), icon: Users, description: "可见用户总数", color: "blue" },
    { title: "活跃游戏", value: Math.max(0, stats.activeGames), icon: Gamepad2, description: "当前运行中", color: "green" },
    { title: "API 调用量", value: Math.max(0, stats.monthlyApiCalls), icon: Activity, description: "本月总计", color: "sky", format: formatApiCalls },
    { title: "可用 Gift Code", value: Math.max(0, stats.availableGiftCodes), icon: Gift, description: "待使用", color: "orange" },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">管理概览</h2>
        <p className="text-muted-foreground">平台整体运营数据与最近管理操作</p>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {cards.map((stat) => {
          const colors = COLOR_CLASSES[stat.color]
          return (
            <Card key={stat.title} className="shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">{stat.title}</CardTitle>
                <div className={`rounded-lg p-2 ${colors.bg}`}>
                  <stat.icon className={`h-4 w-4 ${colors.text}`} />
                </div>
              </CardHeader>
              <CardContent>
                <div className={`text-2xl font-bold ${colors.number}`}>
                  <SimpleCounter value={stat.value} format={stat.format} duration={2} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{stat.description}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Recent admin activity */}
      <Card className="shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">最近管理操作</CardTitle>
            <CardDescription>来自审计日志的最新平台操作记录</CardDescription>
          </div>
          <Link
            href="/logs"
            className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            查看全部
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent>
          {recentActions.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              暂无管理操作记录
            </div>
          ) : (
            <ul className="divide-y">
              {recentActions.map((a) => {
                const actor = actors[a.adminUserId]
                return (
                  <li key={a.id} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
                        <UserChip
                          userId={a.adminUserId}
                          name={actor?.displayName}
                          imageUrl={actor?.imageUrl}
                        />
                        <span className="text-muted-foreground">{actionLabel(a.actionType)}</span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                        <span>{targetLabel(a.targetType)} ·</span>
                        {a.targetType === "user" ? (
                          <UserChip userId={a.targetId} />
                        ) : a.targetType === "organization" ? (
                          <OrgChip orgId={a.targetId} />
                        ) : (
                          <span className="truncate">{a.targetId}</span>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatRelativeTime(a.createdAt)}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
