"use client"

import { useEffect, useState, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@playkit/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@playkit/ui/chart"
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from "recharts"
import { ChevronRightIcon, CalendarIcon, ClockIcon } from "lucide-react"
import { SkeletonChart } from "@playkit/ui/skeleton"
import { LoadingState, ErrorState } from "@playkit/ui/loading-state"
import { cn } from "@/lib/utils"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@playkit/ui/dropdown-menu"
import { Button } from "@playkit/ui/button"

interface ActivityData {
  timestamp: string
  spend: number
  errors: number
  requestsByModel: Record<string, number>
}

interface ActivityChartProps {
  gameId: string
}

const timeRangeOptions = [
  { value: "30m", label: "最近30分钟" },
  { value: "1h", label: "最近1小时" },
  { value: "12h", label: "最近12小时" },
  { value: "24h", label: "最近24小时" },
  { value: "3d", label: "最近3天" },
  { value: "7d", label: "最近7天" },
  { value: "14d", label: "最近14天" },
  { value: "30d", label: "最近30天" },
]

const formatTimeRangeLabel = (value: string): string => {
  const option = timeRangeOptions.find(opt => opt.value === value)
  return option ? option.label : value
}

export function GameActivityCharts({ gameId }: ActivityChartProps) {
  const [data, setData] = useState<ActivityData[]>([])
  const [models, setModels] = useState<string[]>([])
  const [totals, setTotals] = useState({ requests: 0, spend: 0, errors: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [timeRange, setTimeRange] = useState("12h")

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const response = await fetch(`/api/games/${gameId}/activity?range=${timeRange}`)
      if (!response.ok) {
        throw new Error("Failed to fetch activity data")
      }

      const result = await response.json()
      setData(result.data)
      setModels(result.models || [])
      setTotals(result.totals)
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred")
    } finally {
      setLoading(false)
    }
  }, [gameId, timeRange])

  useEffect(() => {
    fetchData()

    // Refresh data every minute, but only when page is visible/focused
    let interval: NodeJS.Timeout | null = null

    const startPolling = () => {
      if (!interval && !document.hidden) {
        interval = setInterval(fetchData, 60000)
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
        // Fetch immediately when page becomes visible again
        fetchData()
        startPolling()
      }
    }

    // Start polling if page is currently visible
    startPolling()

    // Listen for visibility changes
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      stopPolling()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [fetchData])

  const formatXAxis = (timestamp: string) => {
    const date = new Date(timestamp)
    const now = new Date()
    const diffHours = (now.getTime() - date.getTime()) / (1000 * 60 * 60)
    
    if (diffHours < 1) {
      const minutes = Math.round((now.getTime() - date.getTime()) / (1000 * 60))
      return `${minutes}分钟前`
    } else if (diffHours < 24) {
      return `${Math.round(diffHours)}小时前`
    } else {
      return date.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" })
    }
  }

  const formatTooltipLabel = (timestamp: string) => {
    const date = new Date(timestamp)
    return date.toLocaleString("zh-CN", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    })
  }

  if (loading) {
    return (
      <LoadingState loading={loading}>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <SkeletonChart height="h-48" />
          <SkeletonChart height="h-48" />
          <SkeletonChart height="h-48" />
        </div>
      </LoadingState>
    )
  }

  if (error) {
    return (
      <Card>
        <CardContent className="py-0">
          <ErrorState
            message="无法加载活动数据"
            onRetry={fetchData}
          />
        </CardContent>
      </Card>
    )
  }

  // Generate colors for models
  const modelColors = [
    "hsl(259, 100%, 65%)", // Purple
    "hsl(32, 98%, 83%)",   // Orange  
    "hsl(221, 83%, 53%)",  // Blue
    "hsl(142, 76%, 36%)",  // Green
    "hsl(48, 96%, 53%)",   // Yellow
    "hsl(343, 75%, 59%)",  // Pink
  ]

  const chartConfig = {
    spend: {
      label: "花费",
      color: "hsl(142, 76%, 36%)" // Green color for spend
    },
    errors: {
      label: "错误数", 
      color: "hsl(0, 84%, 60%)" // Red color for errors
    },
    // Dynamic model colors
    ...models.reduce((acc, model, index) => ({
      ...acc,
      [model]: {
        label: model,
        color: modelColors[index % modelColors.length]
      }
    }), {})
  }

  // No data state component - UI Enhanced
  const NoDataState = ({ title }: { title: string }) => (
    <Card className="transition-all duration-200 hover:shadow-lg hover:border-border/80">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium">{title}</CardTitle>
          <ChevronRightIcon className="h-4 w-4 text-muted-foreground" />
        </div>
        <div className="text-2xl font-semibold">
          {title === "花费" ? "¥0.00" : "0"}
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-48 flex flex-col items-center justify-center text-muted-foreground">
          <div className="text-center space-y-2">
            <p className="text-sm">无数据</p>
          </div>
        </div>
      </CardContent>
    </Card>
  )

  // Check if we have any data
  const hasData = data.some(row => 
    row.spend > 0 || 
    row.errors > 0 || 
    Object.values(row.requestsByModel).some(count => count > 0)
  )

  // Show no data state if no data available
  if (!loading && !hasData) {
    return (
      <div className="space-y-4">
        {/* Time Range Selector */}
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-gray-600">数据时间范围</h3>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2">
                <ClockIcon className="h-4 w-4" />
                <span>{formatTimeRangeLabel(timeRange)}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {timeRangeOptions.map((option) => (
                <DropdownMenuItem
                  key={option.value}
                  onClick={() => setTimeRange(option.value)}
                  className={cn(
                    "cursor-pointer",
                    timeRange === option.value && "bg-gray-100"
                  )}
                >
                  {option.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        
        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <NoDataState title="花费" />
          <NoDataState title="模型/请求" />
          <NoDataState title="错误" />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Time Range Selector */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-600">数据时间范围</h3>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="gap-2">
              <ClockIcon className="h-4 w-4" />
              <span>{formatTimeRangeLabel(timeRange)}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {timeRangeOptions.map((option) => (
              <DropdownMenuItem
                key={option.value}
                onClick={() => setTimeRange(option.value)}
                className={cn(
                  "cursor-pointer",
                  timeRange === option.value && "bg-gray-100"
                )}
              >
                {option.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Charts Grid - UI Enhanced */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Spend Chart - UI Enhanced with hover effects */}
      <Card className="transition-all duration-200 hover:shadow-lg hover:border-border/80">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-medium">花费</CardTitle>
            <ChevronRightIcon className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-semibold">
            ¥{totals.spend.toFixed(4)}
          </div>
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-48 w-full">
            <LineChart
              data={data}
              margin={{ top: 5, right: 5, bottom: 5, left: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" strokeOpacity={0.5} vertical={false} />
              <XAxis
                dataKey="timestamp"
                tickFormatter={formatXAxis}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                interval="preserveStartEnd"
                minTickGap={50}
              />
              <YAxis
                hide
                domain={[0, (dataMax: number) => Math.max(10, dataMax * 1.1)]}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={formatTooltipLabel}
                    formatter={(value: any) => [`¥${Number(value).toFixed(4)}`, "花费"]}
                  />
                }
              />
              <Line
                type="monotone"
                dataKey="spend"
                stroke="hsl(142, 76%, 36%)"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
              />
            </LineChart>
          </ChartContainer>
          <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
            <span>{formatTimeRangeLabel(timeRange)}</span>
            <span>现在</span>
          </div>
        </CardContent>
      </Card>

      {/* Requests by Model Chart - UI Enhanced with hover effects */}
      <Card className="transition-all duration-200 hover:shadow-lg hover:border-border/80">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-medium">模型/请求</CardTitle>
            <ChevronRightIcon className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-semibold">
            {totals.requests.toLocaleString()}
          </div>
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-48 w-full">
            <LineChart
              data={data.map(row => ({
                ...row,
                // Flatten requestsByModel for LineChart
                ...row.requestsByModel
              }))}
              margin={{ top: 5, right: 5, bottom: 5, left: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" strokeOpacity={0.5} vertical={false} />
              <XAxis
                dataKey="timestamp"
                tickFormatter={formatXAxis}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                interval="preserveStartEnd"
                minTickGap={50}
              />
              <YAxis
                hide
                domain={[0, (dataMax: number) => Math.max(10, dataMax * 1.1)]}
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
                  stroke={modelColors[index % modelColors.length]}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              ))}
            </LineChart>
          </ChartContainer>
          <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
            <span>{formatTimeRangeLabel(timeRange)}</span>
            <span>现在</span>
          </div>
        </CardContent>
      </Card>

      {/* Errors Chart - UI Enhanced with hover effects */}
      <Card className="transition-all duration-200 hover:shadow-lg hover:border-border/80">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-medium">错误</CardTitle>
            <ChevronRightIcon className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-semibold">
            {totals.errors.toLocaleString()}
          </div>
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig} className="h-48 w-full">
            <LineChart
              data={data}
              margin={{ top: 5, right: 5, bottom: 5, left: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" strokeOpacity={0.5} vertical={false} />
              <XAxis
                dataKey="timestamp"
                tickFormatter={formatXAxis}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                interval="preserveStartEnd"
                minTickGap={50}
              />
              <YAxis
                hide
                domain={[0, (dataMax: number) => Math.max(10, dataMax * 1.1)]}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    labelFormatter={formatTooltipLabel}
                    formatter={(value: any) => [value.toLocaleString(), "错误数"]}
                  />
                }
              />
              <Line
                type="monotone"
                dataKey="errors"
                stroke="hsl(0, 84%, 60%)"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
              />
            </LineChart>
          </ChartContainer>
          <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
            <span>{formatTimeRangeLabel(timeRange)}</span>
            <span>现在</span>
          </div>
        </CardContent>
      </Card>
      </div>
    </div>
  )
}