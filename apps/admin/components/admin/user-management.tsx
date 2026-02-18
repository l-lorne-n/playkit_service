"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Avatar, AvatarFallback, AvatarImage } from "@playkit/ui"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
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
  AlertDialogTrigger,
} from "@playkit/ui"
import { Search, UserCheck, UserX, Shield, Crown, Wrench, Code, User, Users, BarChart3 } from "lucide-react"
import { toast } from "sonner"
import { UsersDataSheet } from "@/components/admin/users-data-sheet"
import { getRoleIcon, getRoleColor, getRoleLabel } from "@/utils/role-helpers"
import { ErrorBoundary } from "@playkit/ui"
import type { Roles } from "@playkit/auth"
import { formatDbDate } from "@/lib/date-utils"

interface UserInfo {
  id: string
  email: string | null
  phoneNumber: string | null
  firstName: string | null
  lastName: string | null
  fullName: string
  imageUrl?: string
  role?: Roles
}

interface RoleStat {
  role: string
  count: number
  last_sync: string
}

interface UserManagementProps {
  userRole: Roles
  onNavigateToOrganization?: (orgId: string) => void
}

export function UserManagement({ userRole, onNavigateToOrganization }: UserManagementProps) {
  const [roleStats, setRoleStats] = useState<RoleStat[]>([])
  const [updating, setUpdating] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)

  // 是否为创建者
  const isCreator = userRole === "creator"
  
  // 调试信息
  console.log(`[USER_MANAGEMENT] Current userRole: ${userRole}, isCreator: ${isCreator}`)

  // 获取角色统计
  const fetchRoleStats = async () => {
    try {
      const response = await fetch("/api/admin/users/role-stats")
      if (!response.ok) throw new Error("获取角色统计失败")
      const data = await response.json()
      setRoleStats(data)
    } catch (error) {
      console.error("Failed to fetch role stats:", error)
    }
  }

  // 手动同步角色
  const handleSyncRoles = async () => {
    if (!isCreator) return
    
    setSyncing(true)
    try {
      toast.success("开始导入", { description: "正在从Clerk导入历史用户数据，这可能需要一些时间..." })

      const response = await fetch("/api/admin/users/sync-roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ syncAll: true })
      })
      
      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "同步失败")
      }
      
      const result = await response.json()
      
      // 显示详细的导入结果
      if (result.errorCount > 0) {
        toast.error("导入完成（有部分错误）", {
          description: `成功导入 ${result.syncCount} 个用户，失败 ${result.errorCount} 个用户`,
        })
      } else {
        toast.success("导入完成", {
          description: `成功导入 ${result.syncCount} 个历史用户的角色信息`,
        })
      }
      
      fetchRoleStats() // 刷新统计
    } catch (error) {
      toast.error("导入失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setSyncing(false)
    }
  }

  // 组件加载时获取角色统计
  useEffect(() => {
    fetchRoleStats()
  }, [])



  const updateUserRole = async (userId: string, newRole: Roles) => {
    setUpdating(userId)
    try {
      const response = await fetch("/api/admin/users/role", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId,
          role: newRole,
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "更新角色失败")
      }

      toast.success("角色更新成功", {
        description: `用户角色已更新为 ${getRoleLabel(newRole)}`,
      })
    } catch (error) {
      console.error("Role update failed:", error)
      toast.error("更新失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setUpdating(null)
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Shield className="w-5 h-5" />
            <span>用户管理</span>
          </CardTitle>
          <CardDescription>
            管理用户账户、角色权限和系统缓存
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="users" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="users" className="flex items-center space-x-2">
                <Users className="w-4 h-4" />
                <span>用户列表</span>
              </TabsTrigger>
              <TabsTrigger value="roles" className="flex items-center space-x-2">
                <BarChart3 className="w-4 h-4" />
                <span>角色缓存管理</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="users" className="mt-6">
              <UsersDataSheet
                userRole={userRole}
                onUpdateRole={updateUserRole}
                onNavigateToOrganization={onNavigateToOrganization}
              />
            </TabsContent>


            <TabsContent value="roles" className="mt-6">
              {/* 角色统计卡片 */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-lg">角色统计与缓存管理</CardTitle>
                      <CardDescription>
                        {isCreator 
                          ? "缓存通过Clerk webhook自动同步，手动同步用于一次性导入历史用户数据" 
                          : "角色统计数据通过Clerk webhook实时同步，无需手动维护"
                        }
                      </CardDescription>
                    </div>
                    {isCreator && (
                      <Button 
                        onClick={handleSyncRoles} 
                        disabled={syncing} 
                        size="sm"
                        variant="outline"
                      >
                        {syncing ? "正在导入历史用户..." : "导入历史用户数据"}
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  {roleStats.length > 0 ? (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {roleStats.map(stat => (
                        <ErrorBoundary key={stat.role} name={`RoleStatCard-${stat.role}`}>
                          <div className="text-center p-3 bg-gray-50 rounded-lg">
                            <div className="flex items-center justify-center mb-2">
                              {getRoleIcon(stat.role as Roles)}
                            </div>
                            <div className="text-2xl font-bold text-gray-900">{stat.count}</div>
                            <div className="text-sm text-gray-600">{getRoleLabel(stat.role as Roles)}</div>
                            <div className="text-xs text-gray-400 mt-1">
                              最后同步: {formatDbDate(stat.last_sync)}
                            </div>
                          </div>
                        </ErrorBoundary>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-gray-500">
                      <Shield className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                      <p className="text-lg font-medium mb-2">暂无角色统计数据</p>
                      <p className="text-sm">
                        {isCreator 
                          ? "点击上方同步按钮导入历史用户数据，新用户将通过webhook自动同步" 
                          : "角色数据通过Clerk webhook自动同步，请稍后刷新页面"
                        }
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}