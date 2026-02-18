"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { TrendingUp, TrendingDown, Minus } from "lucide-react"

interface TicketStats {
  total: number
  byStatus: Record<string, number>
  byCategory: Record<string, number>
  byPriority: Record<string, number>
  recentActivity: {
    todayCreated: number
    todayResolved: number
    avgResponseTime: number
    satisfactionScore: number
  }
}

interface TicketStatsChartProps {
  stats: TicketStats
}

export function TicketStatsChart({ stats }: TicketStatsChartProps) {
  const [chartType, setChartType] = useState("status")

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      'open': 'bg-blue-500',
      'pending': 'bg-yellow-500',
      'in_progress': 'bg-orange-500',
      'resolved': 'bg-green-500',
      'closed': 'bg-gray-500',
      'expired': 'bg-red-500'
    }
    return colors[status] || colors.open
  }

  const getPriorityColor = (priority: string) => {
    const colors: Record<string, string> = {
      'low': 'bg-gray-400',
      'medium': 'bg-blue-500',
      'high': 'bg-orange-500',
      'urgent': 'bg-red-500'
    }
    return colors[priority] || colors.medium
  }

  const renderBarChart = (data: Record<string, number>, getColor: (key: string) => string, title: string) => {
    const maxValue = Math.max(...Object.values(data))
    const total = Object.values(data).reduce((sum, count) => sum + count, 0)

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-medium">{title}</h3>
          <Badge variant="outline">总计: {total}</Badge>
        </div>
        
        <div className="space-y-3">
          {Object.entries(data).map(([key, value]) => {
            const percentage = total > 0 ? (value / total) * 100 : 0
            const barWidth = maxValue > 0 ? (value / maxValue) * 100 : 0
            
            return (
              <div key={key} className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium capitalize">{key}</span>
                  <div className="flex items-center space-x-2">
                    <span>{value}</span>
                    <span className="text-gray-500">({percentage.toFixed(1)}%)</span>
                  </div>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full ${getColor(key)} transition-all duration-500`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* 关键指标 */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="text-center">
          <div className="text-2xl font-bold text-blue-600">{stats.total}</div>
          <div className="text-sm text-gray-600">总工单数</div>
        </div>
        
        <div className="text-center">
          <div className="flex items-center justify-center space-x-1">
            <div className="text-2xl font-bold text-green-600">{stats.recentActivity.todayResolved}</div>
            {stats.recentActivity.todayResolved > stats.recentActivity.todayCreated ? (
              <TrendingUp className="h-4 w-4 text-green-600" />
            ) : stats.recentActivity.todayResolved < stats.recentActivity.todayCreated ? (
              <TrendingDown className="h-4 w-4 text-red-600" />
            ) : (
              <Minus className="h-4 w-4 text-gray-600" />
            )}
          </div>
          <div className="text-sm text-gray-600">今日已解决</div>
        </div>
        
        <div className="text-center">
          <div className="text-2xl font-bold text-orange-600">{stats.recentActivity.todayCreated}</div>
          <div className="text-sm text-gray-600">今日新增</div>
        </div>
        
        <div className="text-center">
          <div className="text-2xl font-bold text-purple-600">{stats.recentActivity.avgResponseTime}h</div>
          <div className="text-sm text-gray-600">平均响应时间</div>
        </div>
      </div>

      {/* 图表类型选择 */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-gray-900">数据分析</h3>
        <Select value={chartType} onValueChange={setChartType}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="status">按状态统计</SelectItem>
            <SelectItem value="category">按分类统计</SelectItem>
            <SelectItem value="priority">按优先级统计</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* 图表内容 */}
      <div className="bg-white p-6 rounded-lg border">
        {chartType === "status" && renderBarChart(stats.byStatus, getStatusColor, "工单状态分布")}
        {chartType === "category" && renderBarChart(stats.byCategory, () => "bg-blue-500", "工单分类分布")}
        {chartType === "priority" && renderBarChart(stats.byPriority, getPriorityColor, "工单优先级分布")}
      </div>

      {/* 满意度指标 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">服务质量指标</CardTitle>
          <CardDescription>基于用户反馈和响应时间的综合评分</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">满意度评分</span>
                <span className="text-sm text-gray-600">{stats.recentActivity.satisfactionScore}/5.0</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="h-2 rounded-full bg-green-500 transition-all duration-500"
                  style={{ width: `${(stats.recentActivity.satisfactionScore / 5) * 100}%` }}
                />
              </div>
            </div>
            
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">响应效率</span>
                <span className="text-sm text-gray-600">
                  {stats.recentActivity.avgResponseTime <= 4 ? "优秀" : 
                   stats.recentActivity.avgResponseTime <= 8 ? "良好" : 
                   stats.recentActivity.avgResponseTime <= 24 ? "一般" : "需改进"}
                </span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className={`h-2 rounded-full transition-all duration-500 ${
                    stats.recentActivity.avgResponseTime <= 4 ? "bg-green-500" :
                    stats.recentActivity.avgResponseTime <= 8 ? "bg-blue-500" :
                    stats.recentActivity.avgResponseTime <= 24 ? "bg-yellow-500" : "bg-red-500"
                  }`}
                  style={{ 
                    width: `${Math.max(20, Math.min(100, 100 - (stats.recentActivity.avgResponseTime - 1) * 10))}%` 
                  }}
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}