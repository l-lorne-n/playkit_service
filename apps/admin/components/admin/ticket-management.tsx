"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import {
  Ticket,
  Users,
  TrendingUp,
  Clock,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Search,
  UserPlus,
  MessageSquare,
  BarChart3,
  RefreshCw
} from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { toast } from "sonner"
import { TicketWithDetails, TicketCategory } from "@playkit/db"
import { AdminTicketList } from "./admin-ticket-list"
import { CategoryMaintainerDialog } from "./category-maintainer-dialog"
import { TicketStatsChart } from "./ticket-stats-chart"

// 固定的工单分类
const FIXED_CATEGORIES = [
  { id: 'account', name: 'account', description: '账户问题' },
  { id: 'billing', name: 'billing', description: '账单问题' },
  { id: 'bug', name: 'bug', description: '错误报告' },
  { id: 'feature', name: 'feature', description: '功能请求' },
  { id: 'general', name: 'general', description: '常见问题' },
  { id: 'technical--unity', name: 'technical--unity', description: 'Unity SDK' },
  { id: 'technical--js', name: 'technical--js', description: 'JavaScript SDK' },
  { id: 'technical--unreal', name: 'technical--unreal', description: 'Unreal SDK' },
  { id: 'technical--godot', name: 'technical--godot', description: 'Godot SDK' },
  { id: 'technical--general', name: 'technical--general', description: '通用技术问题' }
]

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

export function TicketManagement() {
  const [activeTab, setActiveTab] = useState("overview")
  const [tickets, setTickets] = useState<TicketWithDetails[]>([])
  const [categories, setCategories] = useState<TicketCategory[]>([])
  const [stats, setStats] = useState<TicketStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedCategory, setSelectedCategory] = useState<string>("all")
  const [selectedStatus, setSelectedStatus] = useState<string>("all")
  const [searchTerm, setSearchTerm] = useState("")
  const [maintainerDialogOpen, setMaintainerDialogOpen] = useState(false)
  const [selectedCategoryForMaintainer, setSelectedCategoryForMaintainer] = useState<string>("")

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      await Promise.all([
        loadTickets(),
        loadCategories(),
        loadStats()
      ])
    } catch (error) {
      console.error("Failed to load data:", error)
      toast.error("加载数据失败")
    } finally {
      setLoading(false)
    }
  }

  const loadTickets = async () => {
    try {
      const params = new URLSearchParams()
      if (selectedCategory !== "all") params.append('categoryId', selectedCategory)
      if (selectedStatus !== "all") params.append('status', selectedStatus)

      const response = await fetch(`/api/admin/support/tickets?${params.toString()}`)
      if (response.ok) {
        const data = await response.json()
        setTickets(data.tickets || [])
      }
    } catch (error) {
      console.error("Failed to load tickets:", error)
    }
  }

  const loadCategories = async () => {
    try {
      const response = await fetch('/api/admin/support/categories')
      if (response.ok) {
        const data = await response.json()
        setCategories(data.categories || [])
      }
    } catch (error) {
      console.error("Failed to load categories:", error)
    }
  }

  const loadStats = async () => {
    try {
      const response = await fetch('/api/admin/support/stats')
      if (response.ok) {
        const data = await response.json()
        setStats(data)
      }
    } catch (error) {
      console.error("Failed to load stats:", error)
    }
  }

  useEffect(() => {
    loadTickets()
  }, [selectedCategory, selectedStatus])

  const openMaintainerDialog = (categoryId: string) => {
    setSelectedCategoryForMaintainer(categoryId)
    setMaintainerDialogOpen(true)
  }

  const handleAssignTicket = async (ticketId: string, assignedTo: string) => {
    try {
      const response = await fetch(`/api/admin/support/tickets/${ticketId}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedTo })
      })

      if (response.ok) {
        toast.success("工单指派成功")
        loadTickets()
      } else {
        const error = await response.json()
        toast.error(error.error || "指派失败")
      }
    } catch (error) {
      console.error("Failed to assign ticket:", error)
      toast.error("指派失败")
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'open':
        return <AlertTriangle className="h-4 w-4 text-blue-500" />
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-500" />
      case 'in_progress':
        return <Clock className="h-4 w-4 text-orange-500" />
      case 'resolved':
        return <CheckCircle className="h-4 w-4 text-green-500" />
      case 'closed':
        return <CheckCircle className="h-4 w-4 text-gray-500" />
      case 'expired':
        return <XCircle className="h-4 w-4 text-red-500" />
      default:
        return <Ticket className="h-4 w-4 text-gray-500" />
    }
  }

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      'open': 'bg-blue-100 text-blue-800',
      'pending': 'bg-yellow-100 text-yellow-800',
      'in_progress': 'bg-orange-100 text-orange-800',
      'resolved': 'bg-green-100 text-green-800',
      'closed': 'bg-gray-100 text-gray-800',
      'expired': 'bg-red-100 text-red-800'
    }
    return colors[status] || colors.open
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-2 text-sm text-gray-600">加载中...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <MessageSquare className="w-6 h-6" />
            工单管理
          </h2>
          <p className="text-gray-600 mt-1">管理所有用户工单和支持请求</p>
        </div>
        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            onClick={() => openMaintainerDialog("")}
            size="sm"
          >
            <UserPlus className="h-4 w-4 mr-2" />
            管理负责人
          </Button>
          <Button onClick={() => window.location.href = '/api/cron/expire-tickets'} size="sm">
            <Clock className="h-4 w-4 mr-2" />
            处理过期工单
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="overview" className="flex items-center space-x-2">
            <BarChart3 className="h-4 w-4" />
            <span>概览</span>
          </TabsTrigger>
          <TabsTrigger value="tickets" className="flex items-center space-x-2">
            <Ticket className="h-4 w-4" />
            <span>工单列表</span>
          </TabsTrigger>
          <TabsTrigger value="analytics" className="flex items-center space-x-2">
            <TrendingUp className="h-4 w-4" />
            <span>数据分析</span>
          </TabsTrigger>
        </TabsList>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.2 }}
          >
            {/* 概览 */}
            <TabsContent value="overview" className="mt-6 space-y-6">
              {stats && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <Card>
                    <CardContent className="p-6">
                      <div className="flex items-center space-x-3">
                        <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                          <Ticket className="h-6 w-6 text-blue-600" />
                        </div>
                        <div>
                          <p className="text-2xl font-bold text-gray-900">{stats.total}</p>
                          <p className="text-sm text-gray-600">总工单数</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardContent className="p-6">
                      <div className="flex items-center space-x-3">
                        <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                          <CheckCircle className="h-6 w-6 text-green-600" />
                        </div>
                        <div>
                          <p className="text-2xl font-bold text-gray-900">{stats.recentActivity.todayResolved}</p>
                          <p className="text-sm text-gray-600">今日已解决</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardContent className="p-6">
                      <div className="flex items-center space-x-3">
                        <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center">
                          <AlertTriangle className="h-6 w-6 text-orange-600" />
                        </div>
                        <div>
                          <p className="text-2xl font-bold text-gray-900">{stats.recentActivity.todayCreated}</p>
                          <p className="text-sm text-gray-600">今日新增</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardContent className="p-6">
                      <div className="flex items-center space-x-3">
                        <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center">
                          <Clock className="h-6 w-6 text-purple-600" />
                        </div>
                        <div>
                          <p className="text-2xl font-bold text-gray-900">{stats.recentActivity.avgResponseTime}h</p>
                          <p className="text-sm text-gray-600">平均响应时间</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}

              {stats && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-lg">状态分布</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {Object.entries(stats.byStatus).map(([status, count]) => (
                          <div key={status} className="flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                              {getStatusIcon(status)}
                              <span className="capitalize">{status}</span>
                            </div>
                            <Badge className={getStatusColor(status)}>
                              {count}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-lg">分类分布</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {Object.entries(stats.byCategory).map(([category, count]) => (
                          <div key={category} className="flex items-center justify-between">
                            <span>{FIXED_CATEGORIES.find(c => c.name === category)?.description || category}</span>
                            <Badge variant="outline">{count}</Badge>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}
            </TabsContent>

            {/* 工单列表 */}
            <TabsContent value="tickets" className="mt-6 space-y-4">
              <div className="flex flex-col md:flex-row gap-4">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="搜索工单..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                </div>
                <Button variant="outline" onClick={loadTickets} size="icon">
                  <RefreshCw className="h-4 w-4" />
                </Button>
                <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                  <SelectTrigger className="w-full md:w-48">
                    <SelectValue placeholder="分类" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">所有分类</SelectItem>
                    {FIXED_CATEGORIES.map((category) => (
                      <SelectItem key={category.id} value={category.name}>
                        {category.description}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                  <SelectTrigger className="w-full md:w-40">
                    <SelectValue placeholder="状态" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">所有状态</SelectItem>
                    <SelectItem value="open">待处理</SelectItem>
                    <SelectItem value="pending">等待回复</SelectItem>
                    <SelectItem value="in_progress">处理中</SelectItem>
                    <SelectItem value="resolved">已解决</SelectItem>
                    <SelectItem value="closed">已关闭</SelectItem>
                    <SelectItem value="expired">已过期</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <AdminTicketList
                tickets={tickets}
                searchTerm={searchTerm}
                onAssign={handleAssignTicket}
                onRefresh={loadTickets}
              />
            </TabsContent>

            {/* 数据分析 */}
            <TabsContent value="analytics" className="mt-6 space-y-6">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">工单趋势分析</CardTitle>
                  <CardDescription>过去30天的工单创建和处理趋势</CardDescription>
                </CardHeader>
                <CardContent>
                  {stats && <TicketStatsChart stats={stats} />}
                </CardContent>
              </Card>
            </TabsContent>
          </motion.div>
        </AnimatePresence>
      </Tabs>

      {/* 分类负责人管理对话框 */}
      <CategoryMaintainerDialog
        open={maintainerDialogOpen}
        onOpenChange={setMaintainerDialogOpen}
        categoryId={selectedCategoryForMaintainer}
        categories={categories}
        onSuccess={() => {
          loadData()
        }}
      />
    </div>
  )
}
