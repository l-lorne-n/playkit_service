"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@playkit/ui"
import { SimpleCounter } from "@playkit/ui"
import { Skeleton } from "@playkit/ui"
import { Alert, AlertDescription } from "@playkit/ui"
import { Users, Gamepad2, Activity, Gift, RefreshCw } from "lucide-react"
import type { UserRole } from "@playkit/auth/client"

interface AdminStatsOverviewProps {
  userRole: UserRole
}

interface Stats {
  totalUsers: number
  activeGames: number
  totalApiCalls: number
  availableGiftCodes: number
  monthlyApiCalls: number
}

export function AdminStatsOverview(_props: AdminStatsOverviewProps) {
  const [stats, setStats] = useState<Stats>({
    totalUsers: 0,
    activeGames: 0,
    totalApiCalls: 0,
    availableGiftCodes: 0,
    monthlyApiCalls: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchStats = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await fetch("/api/admin/stats?type=overview")
      if (response.ok) {
        const data = await response.json()
        const validatedStats: Stats = {
          totalUsers: typeof data.totalUsers === 'number' ? data.totalUsers : 0,
          activeGames: typeof data.activeGames === 'number' ? data.activeGames : 0,
          totalApiCalls: typeof data.totalApiCalls === 'number' ? data.totalApiCalls : 0,
          availableGiftCodes: typeof data.availableGiftCodes === 'number' ? data.availableGiftCodes : 0,
          monthlyApiCalls: typeof data.monthlyApiCalls === 'number' ? data.monthlyApiCalls : 0,
        }
        setStats(validatedStats)
      } else {
        setError(`获取统计数据失败 (${response.status})`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "获取统计数据时发生网络错误")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchStats()
  }, [fetchStats])

  const formatApiCalls = (val: number) => {
    if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`
    if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`
    return val.toString()
  }

  const formattedStats = [
    {
      title: "总用户数",
      value: Math.max(0, stats.totalUsers),
      icon: Users,
      description: "注册用户总数",
      color: "blue" as const,
    },
    {
      title: "活跃游戏",
      value: Math.max(0, stats.activeGames),
      icon: Gamepad2,
      description: "当前运行中",
      color: "green" as const,
    },
    {
      title: "API调用量",
      value: Math.max(0, stats.monthlyApiCalls),
      icon: Activity,
      description: "本月总计",
      color: "sky" as const,
      format: formatApiCalls,
    },
    {
      title: "可用Gift Code",
      value: Math.max(0, stats.availableGiftCodes),
      icon: Gift,
      description: "待使用",
      color: "orange" as const,
    },
  ]

  const getColorClasses = (color: string) => {
    const colorMap = {
      blue: { bg: "bg-blue-100 dark:bg-blue-950", text: "text-blue-600 dark:text-blue-400", number: "text-blue-600 dark:text-blue-400" },
      green: { bg: "bg-green-100 dark:bg-green-950", text: "text-green-600 dark:text-green-400", number: "text-green-600 dark:text-green-400" },
      sky: { bg: "bg-sky-100 dark:bg-sky-950", text: "text-sky-600 dark:text-sky-400", number: "text-sky-600 dark:text-sky-400" },
      orange: { bg: "bg-orange-100 dark:bg-orange-950", text: "text-orange-600 dark:text-orange-400", number: "text-orange-600 dark:text-orange-400" }
    }
    return colorMap[color as keyof typeof colorMap] || colorMap.blue
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">管理概览</h2>
        <p className="text-muted-foreground">
          平台整体运营数据统计
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription className="flex items-center justify-between">
            <span>{error}</span>
            <button
              onClick={fetchStats}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium bg-destructive/10 hover:bg-destructive/20 transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              重试
            </button>
          </AlertDescription>
        </Alert>
      )}

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {formattedStats.map((stat) => {
          const colors = getColorClasses(stat.color)
          return (
            <Card key={stat.title} className="shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  {stat.title}
                </CardTitle>
                <div className={`p-2 ${colors.bg} rounded-lg`}>
                  <stat.icon className={`h-4 w-4 ${colors.text}`} />
                </div>
              </CardHeader>
              <CardContent>
                <div className={`text-2xl font-bold ${colors.number}`}>
                  {loading ? (
                    <Skeleton className="h-8 w-20" />
                  ) : (
                    <SimpleCounter
                      value={stat.value}
                      format={stat.format}
                      duration={2}
                    />
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {stat.description}
                </p>
              </CardContent>
            </Card>
          )
        })}
      </div>


    </div>
  )
}
