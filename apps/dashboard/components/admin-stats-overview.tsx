"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { SimpleCounter } from "@playkit/ui/simple-counter"
import { Users, Gamepad2, Activity, Gift } from "lucide-react"
import type { UserRole } from "@/lib/auth-client"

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

export function AdminStatsOverview({ userRole }: AdminStatsOverviewProps) {
  const [stats, setStats] = useState<Stats>({
    totalUsers: 0,
    activeGames: 0,
    totalApiCalls: 0,
    availableGiftCodes: 0,
    monthlyApiCalls: 0,
  })
  const [loading, setLoading] = useState(true)

  // 获取统计数据
  useEffect(() => {
    const fetchStats = async () => {
      try {
        console.log("[ADMIN OVERVIEW] Fetching stats...")
        const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL || 'https://admin.playkit.ai'
        const response = await fetch(`${adminUrl}/api/admin/stats?type=overview`)
        if (response.ok) {
          const data = await response.json()
          console.log("[ADMIN OVERVIEW] Stats received:", data)
          // Ensure all stats are valid numbers
          const validatedStats = {
            totalUsers: typeof data.totalUsers === 'number' ? data.totalUsers : 0,
            activeGames: typeof data.activeGames === 'number' ? data.activeGames : 0,
            totalApiCalls: typeof data.totalApiCalls === 'number' ? data.totalApiCalls : 0,
            availableGiftCodes: typeof data.availableGiftCodes === 'number' ? data.availableGiftCodes : 0,
            monthlyApiCalls: typeof data.monthlyApiCalls === 'number' ? data.monthlyApiCalls : 0,
          }
          console.log("[ADMIN OVERVIEW] Validated stats:", validatedStats)
          setStats(validatedStats)
        } else {
          console.error("[ADMIN OVERVIEW] Failed to fetch stats:", response.status, response.statusText)
        }
      } catch (error) {
        console.error("[ADMIN OVERVIEW] Error fetching stats:", error)
      } finally {
        setLoading(false)
      }
    }

    fetchStats()
  }, [])

  const formattedStats = [
    {
      title: "总用户数",
      value: loading ? 0 : Math.max(0, stats.totalUsers),
      icon: Users,
      description: "注册用户总数",
      color: "blue" as const,
    },
    {
      title: "活跃游戏",
      value: loading ? 0 : Math.max(0, stats.activeGames),
      icon: Gamepad2,
      description: "当前运行中",
      color: "green" as const,
    },
    {
      title: "API调用量",
      value: loading ? 0 : Math.max(0, stats.monthlyApiCalls),
      icon: Activity,
      description: "本月总计",
      color: "sky" as const,
      format: (val: number) => val > 1000 ? `${(val / 1000).toFixed(1)}K` : val.toString()
    },
    {
      title: "可用Gift Code",
      value: loading ? 0 : Math.max(0, stats.availableGiftCodes),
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

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {formattedStats.map((stat, index) => {
          const colors = getColorClasses(stat.color)
          return (
            <Card key={index} className="shadow-sm">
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
                  <SimpleCounter
                    value={stat.value}
                    format={stat.format}
                    duration={2}
                  />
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
