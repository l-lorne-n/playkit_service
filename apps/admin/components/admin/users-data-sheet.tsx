"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Avatar, AvatarFallback, AvatarImage } from "@playkit/ui"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@playkit/ui"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@playkit/ui"
import {
  RefreshCw,
  Users,
  Filter,
  Crown,
  Shield,
  Wrench,
  Code,
  User,
  ChevronRight,
  Mail,
  Phone,
  CheckCircle,
  XCircle,
  MoreHorizontal,
  Settings,
  UserMinus,
  Wallet
} from "lucide-react"
import { toast } from "sonner"
import { LoadingSpinner, InlineSpinner } from "@playkit/ui"
import { UserManagementModal } from "@/components/admin/user-management-modal"
import { motion } from "framer-motion"
import { getRoleIcon, getRoleColor, getRoleLabel } from "@/utils/role-helpers"
import { ErrorBoundary } from "@playkit/ui"
import type { Roles } from "@playkit/auth"

interface UserData {
  id: string
  email: string | null
  phoneNumber: string | null
  firstName: string | null
  lastName: string | null
  fullName: string
  imageUrl?: string
  role: Roles
  createdAt: number
  lastSignInAt: number | null
  emailVerified: boolean
  banned?: boolean
  // 扩展：钱包余额（可选）
  walletBalance?: number | null
}

interface UsersDataSheetProps {
  userRole: Roles
  onUpdateRole: (userId: string, newRole: Roles) => Promise<void>
  onNavigateToOrganization?: (orgId: string) => void
}

export function UsersDataSheet({ userRole, onUpdateRole, onNavigateToOrganization }: UsersDataSheetProps) {
  const [users, setUsers] = useState<UserData[]>([])
  const [loading, setLoading] = useState(false)
  const [updating, setUpdating] = useState<string | null>(null)
  const [filter, setFilter] = useState<"all" | "non-players">("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [currentPage, setCurrentPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [searchLoading, setSearchLoading] = useState(false)
  const [isSearchMode, setIsSearchMode] = useState(false)
  
  // 角色操作状态
  const [selectedUser, setSelectedUser] = useState<UserData | null>(null)
  const [selectedRole, setSelectedRole] = useState<Roles | null>(null)
  const [showRoleDialog, setShowRoleDialog] = useState(false)
  const [showUserModal, setShowUserModal] = useState(false)
  const [modalUser, setModalUser] = useState<UserData | null>(null)

  // 钱包余额缓存
  const [walletBalances, setWalletBalances] = useState<Record<string, number | null>>({})
  const [loadingWallets, setLoadingWallets] = useState<Set<string>>(new Set())

  const pageSize = 20

  // 格式化余额（紧凑显示）
  const formatBalanceCompact = (balance: number | null | undefined) => {
    if (balance === null || balance === undefined) return '-'
    if (balance >= 1000) return `$${(balance / 1000).toFixed(1)}k`
    if (balance >= 100) return `$${Math.round(balance)}`
    return `$${balance.toFixed(2)}`
  }

  // 获取余额颜色
  const getBalanceColorCompact = (balance: number | null | undefined) => {
    if (balance === null || balance === undefined) return 'text-gray-400'
    if (balance > 10) return 'text-green-600'
    if (balance > 0) return 'text-yellow-600'
    return 'text-red-600'
  }

  // 批量获取钱包余额
  const fetchWalletBalances = async (userIds: string[]) => {
    const idsToFetch = userIds.filter(id => !(id in walletBalances) && !loadingWallets.has(id))
    if (idsToFetch.length === 0) return

    setLoadingWallets(prev => new Set([...prev, ...idsToFetch]))

    // 并行获取钱包信息（每次最多10个）
    const batchSize = 10
    for (let i = 0; i < idsToFetch.length; i += batchSize) {
      const batch = idsToFetch.slice(i, i + batchSize)
      const results = await Promise.allSettled(
        batch.map(async (userId) => {
          const response = await fetch(`/api/admin/wallet/${userId}`)
          if (response.ok) {
            const data = await response.json()
            return { userId, balance: data.wallet?.balanceUsd ?? null }
          }
          return { userId, balance: null }
        })
      )

      const newBalances: Record<string, number | null> = {}
      for (const result of results) {
        if (result.status === 'fulfilled') {
          newBalances[result.value.userId] = result.value.balance
        }
      }

      setWalletBalances(prev => ({ ...prev, ...newBalances }))
    }

    setLoadingWallets(prev => {
      const next = new Set(prev)
      for (const id of idsToFetch) next.delete(id)
      return next
    })
  }
  const isCreator = userRole === "creator"
  const isAdministrator = userRole === "administrator" || userRole === "creator"


  const formatRelativeTime = (timestamp: number) => {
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

  // 检查是否可以修改用户角色
  const canModifyUser = (user: UserData) => {
    // creator可以修改任何人
    if (userRole === "creator") return true
    
    // super_admin可以修改除creator外的任何人
    if (userRole === "super_admin") {
      return user.role !== "creator"
    }
    
    // administrator不能修改creator、super_admin和其他administrator
    if (userRole === "administrator") {
      return user.role !== "creator" && user.role !== "super_admin" && user.role !== "administrator"
    }
    
    // 其他角色不能修改任何人
    return false
  }

  // 获取可分配的角色列表
  const getAvailableRoles = (user: UserData): Roles[] => {
    if (!canModifyUser(user)) return []
    
    if (userRole === "creator") {
      // creator可以分配除了creator以外的所有角色（防止意外降级自己）
      return ["player", "developer", "maintainer", "administrator", "super_admin"]
    }
    
    if (userRole === "super_admin") {
      // super_admin可以分配除creator和super_admin外的所有角色
      return ["player", "developer", "maintainer", "administrator"]
    }
    
    if (userRole === "administrator") {
      // administrator只能分配普通角色
      return ["player", "developer", "maintainer"]
    }
    
    return []
  }

  const fetchUsers = async (page: number = 1, reset: boolean = false) => {
    setLoading(true)
    try {
      const offset = (page - 1) * pageSize
      const response = await fetch(
        `/api/admin/users/all?filter=${filter}&limit=${pageSize}&offset=${offset}`
      )
      
      if (!response.ok) throw new Error("获取用户列表失败")
      
      const data = await response.json()
      
      if (reset || page === 1) {
        setUsers(data.users)
      } else {
        setUsers(prev => [...prev, ...data.users])
      }
      
      setTotalCount(data.totalCount)
      setHasMore(data.hasMore)
      setCurrentPage(page)
    } catch (error) {
      console.error("Failed to fetch users:", error)
      toast.error("获取用户列表失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setLoading(false)
    }
  }

  const searchUsers = async (query: string, page: number = 1, reset: boolean = false) => {
    if (!query.trim()) {
      setIsSearchMode(false)
      fetchUsers(1, true)
      return
    }

    setSearchLoading(true)
    setIsSearchMode(true)
    try {
      const offset = (page - 1) * pageSize
      const response = await fetch(
        `/api/admin/users/search?query=${encodeURIComponent(query)}&limit=${pageSize}&offset=${offset}`
      )
      
      if (!response.ok) {
        if (response.status === 404) {
          // 没有找到用户
          setUsers([])
          setTotalCount(0)
          setHasMore(false)
          setCurrentPage(1)
          return
        }
        throw new Error("搜索用户失败")
      }
      
      const data = await response.json()
      
      if (reset || page === 1) {
        setUsers(data.users)
      } else {
        setUsers(prev => [...prev, ...data.users])
      }
      
      setTotalCount(data.totalCount)
      setHasMore(data.hasMore)
      setCurrentPage(page)
    } catch (error) {
      console.error("Failed to search users:", error)
      toast.error("搜索用户失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setSearchLoading(false)
    }
  }

  const handleRoleChange = (user: UserData, newRole: Roles) => {
    setSelectedUser(user)
    setSelectedRole(newRole)
    setShowRoleDialog(true)
  }

  const openUserModal = (user: UserData) => {
    setModalUser(user)
    setShowUserModal(true)
  }

  const confirmRoleChange = async () => {
    if (!selectedUser || !selectedRole) return
    
    setUpdating(selectedUser.id)
    setShowRoleDialog(false)
    
    try {
      await onUpdateRole(selectedUser.id, selectedRole)
      // 更新本地状态
      setUsers(prev => prev.map(user => 
        user.id === selectedUser.id ? { ...user, role: selectedRole } : user
      ))
      toast.success("角色更新成功", {
        description: `${selectedUser.fullName} 的角色已更新为 ${getRoleLabel(selectedRole)}`,
      })
    } catch (error) {
      toast.error("更新失败", { description: error instanceof Error ? error.message : "权限不足或操作失败" })
    } finally {
      setUpdating(null)
      setSelectedUser(null)
      setSelectedRole(null)
    }
  }

  const handleFilterChange = (newFilter: "all" | "non-players") => {
    setFilter(newFilter)
    setCurrentPage(1)
    setUsers([])
    setSearchQuery("")
    setIsSearchMode(false)
  }

  const handleSearchChange = (query: string) => {
    setSearchQuery(query)
    setCurrentPage(1)
  }

  const filteredUsers = users.filter(user => {
    // Administrator不能看到creator和super_admin用户
    if (userRole === "administrator" && (user.role === "creator" || user.role === "super_admin")) {
      return false
    }
    return true
  })

  const loadMore = () => {
    if (!loading && hasMore) {
      if (isSearchMode) {
        searchUsers(searchQuery, currentPage + 1, false)
      } else {
        fetchUsers(currentPage + 1, false)
      }
    }
  }

  const refresh = () => {
    setUsers([])
    setCurrentPage(1)
    if (isSearchMode && searchQuery) {
      searchUsers(searchQuery, 1, true)
    } else {
      fetchUsers(1, true)
    }
  }

  // 实时搜索效果
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchQuery.trim()) {
        searchUsers(searchQuery, 1, true)
      } else {
        setIsSearchMode(false)
        fetchUsers(1, true)
      }
    }, 1000) // 1秒防抖

    return () => clearTimeout(timeoutId)
  }, [searchQuery])

  useEffect(() => {
    fetchUsers(1, true)
  }, [filter])

  // 当用户列表变化时，批量获取钱包余额
  useEffect(() => {
    if (filteredUsers.length > 0) {
      // 延迟获取，避免频繁请求
      const timeoutId = setTimeout(() => {
        fetchWalletBalances(filteredUsers.map(u => u.id))
      }, 300)
      return () => clearTimeout(timeoutId)
    }
  }, [filteredUsers.map(u => u.id).join(',')])

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center space-x-2">
                <Users className="w-5 h-5" />
                <span>用户数据表</span>
              </CardTitle>
              <CardDescription>
                {filter === "all" 
                  ? `显示所有注册用户 (${totalCount} 个用户)` 
                  : `显示非玩家角色用户 (${totalCount} 个用户)`
                }
              </CardDescription>
            </div>
            <div className="flex items-center space-x-2">
              <Select value={filter} onValueChange={handleFilterChange}>
                <SelectTrigger className="w-40">
                  <Filter className="w-4 h-4 mr-2" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">所有用户</SelectItem>
                  <SelectItem value="non-players">非玩家角色</SelectItem>
                </SelectContent>
              </Select>
              <Button onClick={refresh} disabled={loading} size="sm" variant="outline">
                {loading ? <InlineSpinner size="sm" /> : <RefreshCw className="w-4 h-4 mr-2" />}
                刷新
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {/* 搜索框 */}
          <div className="mb-4">
            <div className="relative">
              <Users className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="实时搜索用户名、邮箱、手机号或用户ID..."
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="pl-10 pr-10"
              />
              {searchLoading && (
                <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
                  <InlineSpinner size="sm" />
                </div>
              )}
            </div>
            {isSearchMode && (
              <p className="text-xs text-blue-600 mt-1">
                正在搜索 "{searchQuery}"...
              </p>
            )}
          </div>

          {/* 用户表格 */}
          {loading && users.length === 0 ? (
            <LoadingSpinner text="加载用户数据中..." />
          ) : filteredUsers.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Users className="w-12 h-12 mx-auto mb-4 text-gray-300" />
              <p className="text-lg font-medium mb-2">
                {searchQuery ? "未找到匹配的用户" : "暂无用户数据"}
              </p>
              <p className="text-sm">
                {searchQuery ? "请尝试其他搜索条件" : "请稍后刷新页面或更改筛选条件"}
              </p>
            </div>
          ) : (
            <>
              <div className="border border-gray-200 rounded-lg overflow-hidden">
                <div className="divide-y divide-gray-100">
                  {filteredUsers.map((user) => (
                    <div
                      key={user.id}
                      className="flex items-center px-4 py-1.5 hover:bg-gray-50 text-sm"
                    >
                      {/* User Info - 更紧凑 */}
                      <div className="flex items-center space-x-2 w-56 flex-shrink-0">
                        <Avatar className="h-5 w-5">
                          <AvatarImage src={user.imageUrl} alt={user.fullName} />
                          <AvatarFallback className="text-xs">
                            {user.firstName?.[0] || user.email?.[0] || "?"}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-sm truncate leading-tight">{user.fullName}</div>
                          <div className="text-xs text-gray-500 truncate leading-tight">
                            {user.email || user.id.slice(0, 12)}
                          </div>
                        </div>
                      </div>

                      {/* Role */}
                      <div className="w-24 flex-shrink-0">
                        <div className="flex items-center space-x-1">
                          {getRoleIcon(user.role)}
                          <span className="text-xs">{getRoleLabel(user.role)}</span>
                          {user.banned && (
                            <span className="px-1 py-0.5 rounded text-xs bg-red-100 text-red-700">
                              禁
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Wallet Balance - 新增 */}
                      <div className="w-20 flex-shrink-0">
                        <div className="flex items-center space-x-1">
                          <Wallet className="w-3 h-3 text-gray-400" />
                          {loadingWallets.has(user.id) ? (
                            <InlineSpinner size="sm" />
                          ) : (
                            <span className={`text-xs font-medium ${getBalanceColorCompact(walletBalances[user.id])}`}>
                              {formatBalanceCompact(walletBalances[user.id])}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Contact & Activity - 紧凑化 */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-3 text-xs text-gray-500">
                          {/* Email status */}
                          {user.email && (
                            <div className="flex items-center space-x-0.5">
                              <Mail className="w-3 h-3" />
                              {user.emailVerified ? (
                                <CheckCircle className="w-3 h-3 text-green-600" />
                              ) : (
                                <XCircle className="w-3 h-3 text-orange-600" />
                              )}
                            </div>
                          )}
                          {/* Phone */}
                          {user.phoneNumber && (
                            <div className="flex items-center space-x-0.5">
                              <Phone className="w-3 h-3" />
                            </div>
                          )}
                          <span>注册{formatRelativeTime(user.createdAt)}</span>
                          {user.lastSignInAt && (
                            <span>登录{formatRelativeTime(user.lastSignInAt)}</span>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="w-16 flex-shrink-0 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-xs"
                          onClick={() => openUserModal(user)}
                          disabled={updating === user.id}
                        >
                          {updating === user.id ? (
                            <InlineSpinner size="sm" />
                          ) : (
                            <Settings className="w-3 h-3" />
                          )}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 分页控制 */}
              {hasMore && (
                <div className="flex justify-center mt-4">
                  <Button
                    onClick={loadMore}
                    disabled={loading}
                    variant="outline"
                  >
                    {loading ? (
                      <InlineSpinner size="sm" />
                    ) : (
                      <ChevronRight className="w-4 h-4 mr-2" />
                    )}
                    加载更多用户
                  </Button>
                </div>
              )}

              {/* 统计信息 */}
              <div className="flex justify-between items-center mt-4 text-sm text-gray-500">
                <span>
                  显示 {filteredUsers.length} 个用户
                  {isSearchMode && ` (搜索: "${searchQuery}")`}
                </span>
                <span>
                  {isSearchMode ? `搜索结果` : `总计 ${totalCount} 个${filter === "all" ? "注册用户" : "非玩家用户"}`}
                </span>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* 角色更改确认对话框 */}
      <AlertDialog open={showRoleDialog} onOpenChange={setShowRoleDialog}>
        <AlertDialogContent>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ backdropFilter: 'blur(10px)' }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>确认角色更改</AlertDialogTitle>
              <AlertDialogDescription>
                您确定要将用户 <strong>{selectedUser?.fullName}</strong> 的角色从{" "}
                <strong>{selectedUser ? getRoleLabel(selectedUser.role) : ""}</strong> 更改为{" "}
                <strong>{selectedRole ? getRoleLabel(selectedRole) : ""}</strong> 吗？
                <br />
                <br />
                <span className="text-amber-600">
                  ⚠️ 此操作将立即生效，可能会影响用户的系统访问权限。
                </span>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>取消</AlertDialogCancel>
              <AlertDialogAction onClick={confirmRoleChange}>
                确认更改
              </AlertDialogAction>
            </AlertDialogFooter>
          </motion.div>
        </AlertDialogContent>
      </AlertDialog>

      {/* 用户管理Modal */}
      <UserManagementModal
        user={modalUser}
        open={showUserModal}
        onOpenChange={setShowUserModal}
        currentUserRole={userRole}
        onUserUpdated={() => {
          if (isSearchMode && searchQuery) {
            searchUsers(searchQuery, 1, true)
          } else {
            fetchUsers(1, true)
          }
        }}
        onNavigateToOrganization={onNavigateToOrganization}
      />
    </>
  )
}