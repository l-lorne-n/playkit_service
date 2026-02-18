"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui"
import {
  RefreshCw,
  Settings,
  Trash2,
  Ban,
  Play,
  UserCheck,
  Search,
  Activity,
  FileText,
  Eye,
} from "lucide-react"
import { toast } from "sonner"
import { LoadingSpinner, InlineSpinner } from "@playkit/ui"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@playkit/ui"
import { Avatar, AvatarFallback, AvatarImage } from "@playkit/ui"
import { formatDbTimestamp } from "@/lib/date-utils"

interface Log {
  id: string
  user_id: string
  game_id: string | null
  action: string
  details: any
  ip_address: string | null
  user_agent: string | null
  created_at: string
  game_name?: string
}

interface AdminAction {
  id: string
  admin_user_id: string
  action_type: string
  target_type: string
  target_id: string
  details: any
  created_at: string
}

interface UserInfo {
  id: string
  email: string | null
  first_name: string | null
  last_name: string | null
  image_url: string | null
  phone_number: string | null
}

interface LogsViewerProps {
  gameId?: string
}

const ACTION_TYPE_LABELS: Record<string, string> = {
  create_game: "创建游戏",
  update_game: "更新游戏",
  delete_game: "删除游戏",
  suspend_game: "暂停游戏",
  unsuspend_game: "恢复游戏",
  transfer_game: "转移游戏",
  create_endpoint: "创建端点",
  update_endpoint: "更新端点",
  delete_endpoint: "删除端点",
  suspend_endpoint: "暂停端点",
  unsuspend_endpoint: "恢复端点",
}

const ACTION_TYPE_ICONS: Record<string, any> = {
  create_game: Settings,
  update_game: Settings,
  delete_game: Trash2,
  suspend_game: Ban,
  unsuspend_game: Play,
  transfer_game: UserCheck,
  create_endpoint: Settings,
  update_endpoint: Settings,
  delete_endpoint: Trash2,
  suspend_endpoint: Ban,
  unsuspend_endpoint: Play,
}

const TARGET_TYPE_LABELS: Record<string, string> = {
  game: "游戏",
  endpoint: "端点",
  user: "用户",
}

export function LogsViewer({ gameId }: LogsViewerProps) {
  const [systemLogs, setSystemLogs] = useState<Log[]>([])
  const [adminActions, setAdminActions] = useState<AdminAction[]>([])
  const [users, setUsers] = useState<Record<string, UserInfo>>({})
  const [loading, setLoading] = useState(true)
  const [usersLoading, setUsersLoading] = useState(false)
  const [activeTab, setActiveTab] = useState("requests")

  // 请求日志筛选
  const [gameFilter, setGameFilter] = useState(gameId || "")
  const [actionFilter, setActionFilter] = useState("")
  
  // 分页状态
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalRecords, setTotalRecords] = useState(0)
  const itemsPerPage = 50

  // 管理员操作筛选
  const [adminFilter, setAdminFilter] = useState("")
  const [actionTypeFilter, setActionTypeFilter] = useState("all")
  const [targetTypeFilter, setTargetTypeFilter] = useState("all")

  // 详情对话框状态
  const [showDetailsDialog, setShowDetailsDialog] = useState(false)
  const [selectedSystemLog, setSelectedSystemLog] = useState<Log | null>(null)
  const [selectedAdminAction, setSelectedAdminAction] = useState<AdminAction | null>(null)

  // 批量获取用户信息
  const fetchUsersInfo = async (userIds: string[]) => {
    if (userIds.length === 0) return

    setUsersLoading(true)
    try {
      const response = await fetch("/api/admin/users/batch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ userIds }),
      })

      if (!response.ok) {
        throw new Error("获取用户信息失败")
      }

      const data = await response.json()
      setUsers(prevUsers => ({ ...prevUsers, ...data.users }))
    } catch (error) {
      console.error("Failed to fetch user info:", error)
    } finally {
      setUsersLoading(false)
    }
  }

  // 用户信息渲染函数
  const renderUserInfo = (userId: string, mode: "compact" | "default" = "compact") => {
    const userInfo = users[userId]
    
    if (usersLoading && !userInfo) {
      return (
        <div className="flex items-center space-x-2">
          <div className="h-6 w-6 rounded-full bg-gray-200 animate-pulse"></div>
          <div className="h-4 w-20 bg-gray-200 animate-pulse rounded"></div>
        </div>
      )
    }

    const getDisplayName = () => {
      if (userInfo) {
        if (userInfo.first_name && userInfo.last_name) {
          return `${userInfo.first_name} ${userInfo.last_name}`
        }
        if (userInfo.first_name) {
          return userInfo.first_name
        }
        if (userInfo.email) {
          return userInfo.email
        }
        if (userInfo.phone_number) {
          return userInfo.phone_number
        }
      }
      return userId
    }

    const getFallback = () => {
      if (userInfo) {
        if (userInfo.first_name && userInfo.first_name.length > 0) {
          return userInfo.first_name[0].toUpperCase()
        }
        if (userInfo.email && userInfo.email.length > 0) {
          return userInfo.email[0].toUpperCase()
        }
      }
      return "?"
    }

    if (mode === "compact") {
      return (
        <div className="flex items-center space-x-2">
          <Avatar className="h-6 w-6">
            <AvatarImage src={userInfo?.image_url || ""} />
            <AvatarFallback className="text-xs">{getFallback()}</AvatarFallback>
          </Avatar>
          <span className="text-sm font-medium">{getDisplayName()}</span>
        </div>
      )
    }

    return (
      <div className="flex items-center space-x-3">
        <Avatar className="h-8 w-8">
          <AvatarImage src={userInfo?.image_url || ""} />
          <AvatarFallback className="text-xs">{getFallback()}</AvatarFallback>
        </Avatar>
        <div className="flex flex-col">
          <span className="text-sm font-medium">{getDisplayName()}</span>
          {userInfo?.email && userInfo.email !== getDisplayName() && (
            <span className="text-xs text-gray-500">{userInfo.email}</span>
          )}
          <span className="text-xs text-gray-500">ID: {userId}</span>
        </div>
      </div>
    )
  }

  const fetchSystemLogs = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams()
      if (gameFilter) params.append("gameId", gameFilter)
      if (actionFilter) params.append("action", actionFilter)
      params.append("limit", itemsPerPage.toString())
      params.append("page", currentPage.toString())

      console.log(`[CLIENT] Fetching system logs with params:`, params.toString())

      const response = await fetch(`/api/admin/logs?${params}`)
      if (!response.ok) {
        throw new Error("获取系统日志失败")
      }
      const data = await response.json()
      console.log(`[CLIENT] System logs response:`, data)

      const logs = Array.isArray(data.logs) ? data.logs : Array.isArray(data) ? data : []
      setSystemLogs(logs)
      setTotalRecords(data.total || logs.length)
      setTotalPages(Math.ceil((data.total || logs.length) / itemsPerPage))

      // 提取唯一的用户ID并批量获取用户信息
      const uniqueUserIds = [...new Set(logs.map((log: Log) => log.user_id))] as string[]
      if (uniqueUserIds.length > 0) {
        fetchUsersInfo(uniqueUserIds)
      }
    } catch (error) {
      console.error("Failed to fetch system logs:", error)
      toast.error("获取失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setLoading(false)
    }
  }

  const fetchAdminActions = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams()
      if (adminFilter) params.append("adminUserId", adminFilter)
      if (actionTypeFilter !== "all") params.append("actionType", actionTypeFilter)
      if (targetTypeFilter !== "all") params.append("targetType", targetTypeFilter)
      params.append("limit", "100")

      console.log(`[CLIENT] Fetching admin actions with params:`, params.toString())

      const response = await fetch(`/api/admin/actions?${params}`)
      if (!response.ok) {
        throw new Error("获取管理员操作记录失败")
      }
      const data = await response.json()
      console.log(`[CLIENT] Admin actions response:`, data)

      const actions = Array.isArray(data) ? data : []
      setAdminActions(actions)
      
      // 提取唯一的管理员用户ID并批量获取用户信息
      const uniqueAdminIds = [...new Set(actions.map((action: AdminAction) => action.admin_user_id))]
      if (uniqueAdminIds.length > 0) {
        fetchUsersInfo(uniqueAdminIds)
      }
    } catch (error) {
      console.error("Failed to fetch admin actions:", error)
      toast.error("获取失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (activeTab === "requests") {
      fetchSystemLogs()
    } else {
      fetchAdminActions()
    }
  }, [activeTab, gameFilter, actionFilter, currentPage, adminFilter, actionTypeFilter, targetTypeFilter])

  // 重置分页当筛选条件改变时
  useEffect(() => {
    setCurrentPage(1)
  }, [gameFilter, actionFilter])

  const getActionBadge = (actionType: string) => {
    const Icon = ACTION_TYPE_ICONS[actionType] || Settings
    const label = ACTION_TYPE_LABELS[actionType] || actionType

    let variant: "default" | "destructive" | "secondary" | "outline" = "default"
    if (actionType.includes("delete") || actionType.includes("suspend")) {
      variant = "destructive"
    } else if (actionType.includes("unsuspend") || actionType.includes("create")) {
      variant = "secondary"
    }

    return (
      <Badge variant={variant} className="flex items-center space-x-1">
        <Icon className="w-3 h-3" />
        <span>{label}</span>
      </Badge>
    )
  }

  const formatDetails = (details: any) => {
    if (!details) return "无详细信息"

    try {
      const parsed = typeof details === "string" ? JSON.parse(details) : details
      
      // 智能格式化：提取关键信息
      const formatValue = (key: string, value: any): string => {
        if (value === null || value === undefined) return `${key}=null`
        
        if (typeof value === 'object' && value !== null) {
          if (Array.isArray(value)) {
            return `${key}=[${value.length} items]`
          }
          
          // 尝试提取对象的关键信息
          const extractObjectInfo = (obj: any): string => {
            const keys = Object.keys(obj)
            if (keys.length === 0) return '{}'
            
            // 常见的标识符字段
            const idFields = ['id', 'userId', 'gameId', 'endpointId', 'name', 'title', 'type', 'status', 'method', 'url', 'error', 'message']
            const importantKeys = keys.filter(k => idFields.includes(k)).slice(0, 2)
            
            if (importantKeys.length > 0) {
              const keyValues = importantKeys.map(k => {
                const v = obj[k]
                if (typeof v === 'string' && v.length > 20) {
                  return `${k}:${v.slice(0, 17)}...`
                }
                return `${k}:${v}`
              })
              return `{${keyValues.join(', ')}}`
            }
            
            // 如果没有找到重要字段，显示前两个字段
            const firstKeys = keys.slice(0, 2)
            const keyValues = firstKeys.map(k => {
              const v = obj[k]
              if (typeof v === 'string' && v.length > 15) {
                return `${k}:${v.slice(0, 12)}...`
              }
              if (typeof v === 'object') return `${k}:{...}`
              return `${k}:${v}`
            })
            const suffix = keys.length > 2 ? ', ...' : ''
            return `{${keyValues.join(', ')}${suffix}}`
          }
          
          return `${key}=${extractObjectInfo(value)}`
        }
        
        if (typeof value === 'string' && value.length > 40) {
          return `${key}="${value.slice(0, 37)}..."`
        }
        
        if (typeof value === 'string') {
          return `${key}="${value}"`
        }
        
        return `${key}=${value}`
      }
      
      return Object.entries(parsed)
        .map(([key, value]) => formatValue(key, value))
        .join(' ')
    } catch {
      return String(details).slice(0, 100) + (String(details).length > 100 ? '...' : '')
    }
  }

  const formatRelativeTime = (timestamp: string) => {
    const now = new Date()
    const time = new Date(timestamp)
    const diffMs = now.getTime() - time.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return '刚刚'
    if (diffMins < 60) return `${diffMins}分钟前`
    if (diffHours < 24) return `${diffHours}小时前`
    if (diffDays < 7) return `${diffDays}天前`
    return time.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
  }

  const getStatusDot = (action: string) => {
    if (action.includes('error') || action.includes('fail')) {
      return <div className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0" />
    }
    if (action.includes('success') || action.includes('complete')) {
      return <div className="w-2 h-2 rounded-full bg-green-500 flex-shrink-0" />
    }
    if (action.includes('warn')) {
      return <div className="w-2 h-2 rounded-full bg-yellow-500 flex-shrink-0" />
    }
    return <div className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" />
  }

  const handleRowClick = (log: Log | AdminAction, type: "system" | "admin") => {
    if (type === "system") {
      setSelectedSystemLog(log as Log)
      setSelectedAdminAction(null)
    } else {
      setSelectedAdminAction(log as AdminAction)
      setSelectedSystemLog(null)
    }
    setShowDetailsDialog(true)
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center space-x-2">
                <Activity className="w-5 h-5" />
                <span>系统日志</span>
              </CardTitle>
              <CardDescription>
                查看系统请求日志和管理员操作记录
              </CardDescription>
            </div>
            <Button
              onClick={activeTab === "requests" ? fetchSystemLogs : fetchAdminActions}
              variant="outline"
              size="sm"
              disabled={loading}
              className="h-8 border-gray-200 bg-transparent"
            >
              {loading ? <InlineSpinner size="sm" /> : <RefreshCw className="h-3 w-3 mr-2" />}
              刷新
            </Button>
          </div>
        </CardHeader>
        <Card className="border-0 shadow-sm m-0">
        <CardContent className="p-0">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <div className="border-b border-gray-100 bg-gray-50/30 px-4">
              <TabsList className="h-10 bg-transparent border-0 p-0 space-x-6">
                <TabsTrigger
                  value="requests"
                  className="h-10 px-0 border-0 bg-transparent data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-blue-600 data-[state=active]:text-blue-600 rounded-none font-medium text-sm"
                >
                  <FileText className="w-4 h-4 mr-2" />
                  系统日志
                </TabsTrigger>
                <TabsTrigger
                  value="admin"
                  className="h-10 px-0 border-0 bg-transparent data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-blue-600 data-[state=active]:text-blue-600 rounded-none font-medium text-sm"
                >
                  <Activity className="w-4 h-4 mr-2" />
                  管理员操作记录
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="p-4">
              <TabsContent value="requests" className="mt-0 space-y-4">
                {/* 请求日志筛选器 */}
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <Input
                      placeholder="按游戏ID筛选..."
                      value={gameFilter}
                      onChange={(e) => setGameFilter(e.target.value)}
                      className="pl-10 h-8 text-sm border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                    />
                  </div>
                  <div className="relative flex-1 max-w-sm">
                    <Input
                      placeholder="按操作类型筛选..."
                      value={actionFilter}
                      onChange={(e) => setActionFilter(e.target.value)}
                      className="h-8 text-sm border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                    />
                  </div>
                  <div className="text-xs text-gray-500">
                    第 {currentPage} 页，共 {totalRecords} 条记录
                  </div>
                </div>

                {/* 请求日志表格 */}
                {loading ? (
                  <LoadingSpinner text="加载日志中..." />
                ) : systemLogs.length === 0 ? (
                  <div className="text-center py-8">
                    <div className="w-8 h-8 mx-auto mb-2 bg-gray-100 rounded-full flex items-center justify-center">
                      <FileText className="w-4 h-4 text-gray-400" />
                    </div>
                    <h3 className="text-sm font-medium text-gray-900 mb-1">没有找到日志记录</h3>
                    <p className="text-xs text-gray-500">尝试调整筛选条件或检查是否有日志记录</p>
                  </div>
                ) : (
                  <div className="border border-gray-200 rounded-lg overflow-hidden">
                    <div className="divide-y divide-gray-100">
                      {systemLogs.map((log) => (
                        <div 
                          key={log.id} 
                          className="flex items-center px-4 py-2 hover:bg-gray-50 cursor-pointer group text-sm"
                          onClick={() => handleRowClick(log, "system")}
                        >
                          {/* Status & Time */}
                          <div className="flex items-center space-x-3 w-32 flex-shrink-0">
                            {getStatusDot(log.action)}
                            <div className="text-xs text-gray-500 font-mono">
                              {formatRelativeTime(log.created_at)}
                            </div>
                          </div>
                          
                          {/* User */}
                          <div className="w-40 flex-shrink-0">
                            {log.user_id ? (
                              <div className="flex items-center space-x-2">
                                <Avatar className="h-5 w-5">
                                  <AvatarImage src={users[log.user_id]?.image_url || ""} />
                                  <AvatarFallback className="text-xs">
                                    {users[log.user_id]?.first_name?.[0] || "?"}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="text-xs font-medium truncate">
                                  {users[log.user_id]?.first_name || users[log.user_id]?.email || log.user_id.slice(0, 8)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-gray-500 font-mono">system</span>
                            )}
                          </div>
                          
                          {/* Action & Game */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center space-x-2">
                              <span 
                                className="font-medium text-xs cursor-pointer hover:text-blue-600 hover:underline"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setActionFilter(log.action)
                                }}
                                title="点击筛选此操作类型"
                              >
                                {log.action}
                              </span>
                              {log.game_name && (
                                <>
                                  <span className="text-gray-400">·</span>
                                  <span className="text-xs text-gray-600 truncate">{log.game_name}</span>
                                </>
                              )}
                            </div>
                            {log.details && (
                              <div className="text-xs text-gray-500 truncate mt-0.5">
                                {formatDetails(log.details)}
                              </div>
                            )}
                          </div>
                          
                          {/* IP */}
                          <div className="w-28 text-xs text-gray-500 font-mono flex-shrink-0">
                            {log.ip_address || '-'}
                          </div>
                          
                          {/* Expand Icon */}
                          <div className="w-6 flex justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <Eye className="h-3 w-3 text-gray-400" />
                          </div>
                        </div>
                      ))}
                    </div>
                    
                    {/* 分页控件 */}
                    {!loading && systemLogs.length > 0 && totalPages > 1 && (
                      <div className="flex items-center justify-center space-x-2 pt-4 border-t border-gray-100">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setCurrentPage(currentPage - 1)}
                          disabled={currentPage === 1}
                          className="h-8 px-3 text-xs"
                        >
                          上一页
                        </Button>
                        <div className="flex items-center space-x-1">
                          {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                            let pageNum
                            if (totalPages <= 5) {
                              pageNum = i + 1
                            } else if (currentPage <= 3) {
                              pageNum = i + 1
                            } else if (currentPage >= totalPages - 2) {
                              pageNum = totalPages - 4 + i
                            } else {
                              pageNum = currentPage - 2 + i
                            }
                            
                            return (
                              <Button
                                key={pageNum}
                                variant={currentPage === pageNum ? "default" : "outline"}
                                size="sm"
                                onClick={() => setCurrentPage(pageNum)}
                                className="h-8 w-8 p-0 text-xs"
                              >
                                {pageNum}
                              </Button>
                            )
                          })}
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setCurrentPage(currentPage + 1)}
                          disabled={currentPage === totalPages}
                          className="h-8 px-3 text-xs"
                        >
                          下一页
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="admin" className="mt-0 space-y-4">
                {/* 管理员操作筛选器 */}
                <div className="flex items-center gap-3">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <Input
                      placeholder="按管理员用户ID筛选..."
                      value={adminFilter}
                      onChange={(e) => setAdminFilter(e.target.value)}
                      className="pl-10 h-8 text-sm border-gray-200 focus:border-blue-500 focus:ring-blue-500"
                    />
                  </div>
                  <Select value={actionTypeFilter} onValueChange={setActionTypeFilter}>
                    <SelectTrigger className="w-[120px] h-8 text-sm border-gray-200">
                      <SelectValue placeholder="操作类型" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">所有操作</SelectItem>
                      <SelectItem value="create_game">创建游戏</SelectItem>
                      <SelectItem value="update_game">更新游戏</SelectItem>
                      <SelectItem value="delete_game">删除游戏</SelectItem>
                      <SelectItem value="suspend_game">暂停游戏</SelectItem>
                      <SelectItem value="unsuspend_game">恢复游戏</SelectItem>
                      <SelectItem value="transfer_game">转移游戏</SelectItem>
                      <SelectItem value="suspend_endpoint">暂停端点</SelectItem>
                      <SelectItem value="unsuspend_endpoint">恢复端点</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={targetTypeFilter} onValueChange={setTargetTypeFilter}>
                    <SelectTrigger className="w-[100px] h-8 text-sm border-gray-200">
                      <SelectValue placeholder="目标类型" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">所有类型</SelectItem>
                      <SelectItem value="game">游戏</SelectItem>
                      <SelectItem value="endpoint">端点</SelectItem>
                      <SelectItem value="user">用户</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="text-xs text-gray-500">
                    共 {adminActions.length} 条记录
                  </div>
                </div>

                {/* 管理员操作表格 */}
                {loading ? (
                  <LoadingSpinner text="加载操作记录中..." />
                ) : adminActions.length === 0 ? (
                  <div className="text-center py-8">
                    <div className="w-8 h-8 mx-auto mb-2 bg-gray-100 rounded-full flex items-center justify-center">
                      <Activity className="w-4 h-4 text-gray-400" />
                    </div>
                    <h3 className="text-sm font-medium text-gray-900 mb-1">没有找到管理员操作记录</h3>
                    <p className="text-xs text-gray-500">请检查筛选条件或确认是否有管理员操作记录</p>
                  </div>
                ) : (
                  <div className="border border-gray-200 rounded-lg overflow-hidden">
                    <div className="divide-y divide-gray-100">
                      {adminActions.map((action) => {
                        const Icon = ACTION_TYPE_ICONS[action.action_type] || Settings
                        const isDestructive = action.action_type.includes('delete') || action.action_type.includes('suspend')
                        return (
                          <div 
                            key={action.id} 
                            className="flex items-center px-4 py-2 hover:bg-gray-50 cursor-pointer group text-sm"
                            onClick={() => handleRowClick(action, "admin")}
                          >
                            {/* Status & Time */}
                            <div className="flex items-center space-x-3 w-32 flex-shrink-0">
                              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                                isDestructive ? 'bg-red-500' : 
                                action.action_type.includes('create') ? 'bg-green-500' : 'bg-blue-500'
                              }`} />
                              <div className="text-xs text-gray-500 font-mono">
                                {formatRelativeTime(action.created_at)}
                              </div>
                            </div>
                            
                            {/* Admin User */}
                            <div className="w-40 flex-shrink-0">
                              <div className="flex items-center space-x-2">
                                <Avatar className="h-5 w-5">
                                  <AvatarImage src={users[action.admin_user_id]?.image_url || ""} />
                                  <AvatarFallback className="text-xs">
                                    {users[action.admin_user_id]?.first_name?.[0] || "A"}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="text-xs font-medium truncate">
                                  {users[action.admin_user_id]?.first_name || 
                                   users[action.admin_user_id]?.email || 
                                   action.admin_user_id.slice(0, 8)}
                                </span>
                              </div>
                            </div>
                            
                            {/* Action & Target */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center space-x-2">
                                <Icon className="w-3 h-3 text-gray-500 flex-shrink-0" />
                                <span className="font-medium text-xs">
                                  {ACTION_TYPE_LABELS[action.action_type] || action.action_type}
                                </span>
                                <span className="text-gray-400">·</span>
                                <span className="text-xs text-gray-600">
                                  {TARGET_TYPE_LABELS[action.target_type] || action.target_type}
                                </span>
                              </div>
                              <div className="flex items-center space-x-2 mt-0.5">
                                <code className="text-xs text-gray-500 font-mono">
                                  {action.target_id.slice(0, 16)}...
                                </code>
                                {action.details && (
                                  <span className="text-xs text-gray-500 truncate">
                                    {formatDetails(action.details)}
                                  </span>
                                )}
                              </div>
                            </div>
                            
                            {/* Expand Icon */}
                            <div className="w-6 flex justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                              <Eye className="h-3 w-3 text-gray-400" />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </TabsContent>
            </div>
          </Tabs>
        </CardContent>
        </Card>
      </Card>

      {/* 详情对话框 */}
      <Dialog open={showDetailsDialog} onOpenChange={setShowDetailsDialog}>
        <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedSystemLog ? "系统日志详情" : "管理员操作记录详情"}</DialogTitle>
            <DialogDescription>查看完整的日志或操作记录信息。</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4 text-sm">
            {selectedSystemLog && (
              <>
                <div className="grid grid-cols-4 items-center gap-4">
                  <span className="text-gray-600 font-medium">ID:</span>
                  <span className="col-span-3 font-mono break-all text-sm">{selectedSystemLog.id}</span>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <span className="text-gray-600 font-medium">时间:</span>
                  <span className="col-span-3">{formatDbTimestamp(selectedSystemLog.created_at, "zh-CN")}</span>
                </div>
                <div className="grid grid-cols-4 items-start gap-4">
                  <span className="text-gray-600 font-medium">用户:</span>
                  <div className="col-span-3">
                    {selectedSystemLog.user_id ? (
                      renderUserInfo(selectedSystemLog.user_id, "default")
                    ) : (
                      <Badge variant="outline" className="text-xs">
                        system
                      </Badge>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <span className="text-gray-600 font-medium">游戏ID:</span>
                  <span className="col-span-3 font-mono break-all text-sm">{selectedSystemLog.game_id || "-"}</span>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <span className="text-gray-600 font-medium">游戏名称:</span>
                  <span className="col-span-3">{selectedSystemLog.game_name || "系统操作"}</span>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <span className="text-gray-600 font-medium">操作:</span>
                  <div className="col-span-3 flex items-center space-x-2">
                    <span>{selectedSystemLog.action}</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setActionFilter(selectedSystemLog.action)
                        setShowDetailsDialog(false)
                      }}
                      className="h-6 px-2 text-xs"
                    >
                      筛选此类
                    </Button>
                  </div>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <span className="text-gray-600 font-medium">IP地址:</span>
                  <span className="col-span-3">{selectedSystemLog.ip_address || "-"}</span>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <span className="text-gray-600 font-medium">User Agent:</span>
                  <span className="col-span-3 text-xs break-all">{selectedSystemLog.user_agent || "-"}</span>
                </div>
                <div>
                  <span className="text-gray-600 font-medium block mb-2">详细信息:</span>
                  <pre className="bg-gray-50 p-4 rounded-lg text-xs border whitespace-pre-wrap break-words overflow-wrap-anywhere">
                    <code>{JSON.stringify(selectedSystemLog.details, null, 2)}</code>
                  </pre>
                </div>
              </>
            )}
            {selectedAdminAction && (
              <>
                <div className="grid grid-cols-4 items-center gap-4">
                  <span className="text-gray-600 font-medium">ID:</span>
                  <span className="col-span-3 font-mono break-all text-sm">{selectedAdminAction.id}</span>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <span className="text-gray-600 font-medium">时间:</span>
                  <span className="col-span-3">{formatDbTimestamp(selectedAdminAction.created_at, "zh-CN")}</span>
                </div>
                <div className="grid grid-cols-4 items-start gap-4">
                  <span className="text-gray-600 font-medium">管理员:</span>
                  <div className="col-span-3">
                    {renderUserInfo(selectedAdminAction.admin_user_id, "default")}
                  </div>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <span className="text-gray-600 font-medium">操作类型:</span>
                  <span className="col-span-3">
                    {ACTION_TYPE_LABELS[selectedAdminAction.action_type] || selectedAdminAction.action_type}
                  </span>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <span className="text-gray-600 font-medium">目标类型:</span>
                  <span className="col-span-3">
                    {TARGET_TYPE_LABELS[selectedAdminAction.target_type] || selectedAdminAction.target_type}
                  </span>
                </div>
                <div className="grid grid-cols-4 items-center gap-4">
                  <span className="text-gray-600 font-medium">目标ID:</span>
                  <span className="col-span-3 font-mono break-all text-sm">{selectedAdminAction.target_id}</span>
                </div>
                <div>
                  <span className="text-gray-600 font-medium block mb-2">详细信息:</span>
                  <pre className="bg-gray-50 p-4 rounded-lg text-xs border whitespace-pre-wrap break-words overflow-wrap-anywhere">
                    <code>{JSON.stringify(selectedAdminAction.details, null, 2)}</code>
                  </pre>
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
