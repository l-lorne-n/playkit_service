"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { InlineSpinner } from "@playkit/ui"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import { 
  Mail, 
  UserPlus, 
  X, 
  RefreshCw, 
  Crown, 
  Shield, 
  Wrench, 
  Code,
  Clock,
  CheckCircle,
  XCircle,
  History,
  Ticket,
  Copy,
  Phone
} from "lucide-react"
import { InvitationCodesManagement } from "./invitation-codes-management"
import { toast } from "sonner"
import { motion } from "framer-motion"
import { getRoleIcon, getRoleColor, getRoleLabel } from "@/utils/role-helpers"
import { ErrorBoundary } from "@playkit/ui"
import { formatDbTimestamp } from "@/lib/date-utils"
import type { Roles } from "@playkit/auth"

interface Invitation {
  id: string
  emailAddress: string
  role: string
  status: string
  createdAt: number
  updatedAt: number
  revokedAt?: number | null
}

interface InvitationCode {
  id: string
  code: string
  creator_user_id: string
  target_role: 'developer' | 'maintainer' | 'administrator' | 'super_admin'
  target_contact?: string
  contact_type?: 'email' | 'phone'
  max_uses: number
  current_uses: number
  expires_at?: string
  is_active: boolean
  metadata: any
  created_at: string
  updated_at: string
}

interface InvitationHistory {
  id: string
  admin_user_id: string
  action_type: string
  target_type: string
  target_id: string
  details: any
  created_at: string
}

interface InvitationManagementProps {
  userRole: Roles
}

export function InvitationManagement({ userRole }: InvitationManagementProps) {
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [invitationCodes, setInvitationCodes] = useState<InvitationCode[]>([])
  const [history, setHistory] = useState<InvitationHistory[]>([])
  const [loading, setLoading] = useState(false)
  const [creating, setCreating] = useState(false)
  const [revoking, setRevoking] = useState<string | null>(null)
  
  // 新邀请码表单状态
  const [newInvitation, setNewInvitation] = useState({
    emailAddress: "",
    role: "developer" as Roles,
    maxUses: 1,
    expiresAt: ""
  })

  const isCreator = userRole === "creator"

  // 获取邀请列表（Clerk邀请 - 已弃用）
  const fetchInvitations = async () => {
    try {
      const response = await fetch("/api/admin/invitations/list")
      if (!response.ok) throw new Error("获取邀请列表失败")
      const data = await response.json()
      setInvitations(data.invitations)
    } catch (error) {
      console.error("Failed to fetch invitations:", error)
      toast.error("获取邀请列表失败", { description: error instanceof Error ? error.message : "未知错误" })
    }
  }

  // 获取邀请码列表
  const fetchInvitationCodes = async () => {
    try {
      const response = await fetch("/api/admin/invitation-codes")
      if (!response.ok) throw new Error("获取邀请码列表失败")
      const data = await response.json()
      setInvitationCodes(data.codes)
    } catch (error) {
      console.error("Failed to fetch invitation codes:", error)
      toast.error("获取邀请码列表失败", { description: error instanceof Error ? error.message : "未知错误" })
    }
  }

  // 获取邀请历史
  const fetchHistory = async () => {
    try {
      const response = await fetch("/api/admin/invitations/history")
      if (!response.ok) throw new Error("获取邀请历史失败")
      const data = await response.json()
      setHistory(data.history)
    } catch (error) {
      console.error("Failed to fetch invitation history:", error)
    }
  }

  // 刷新数据
  const refreshData = async () => {
    setLoading(true)
    try {
      await Promise.all([fetchInvitationCodes(), fetchHistory()])
    } finally {
      setLoading(false)
    }
  }

  // 组件加载时获取数据
  useEffect(() => {
    refreshData()
  }, [])

  // 发送用户邀请
  const createInvitation = async () => {
    // 验证邮箱地址
    if (!newInvitation.emailAddress || !newInvitation.emailAddress.includes("@")) {
      toast.error("邮箱地址无效", { description: "请输入有效的邮箱地址" })
      return
    }

    setCreating(true)
    try {
      const requestBody = {
        targetRole: newInvitation.role,
        targetContact: newInvitation.emailAddress,
        contactType: 'email' as const,
        maxUses: 1, // 个人邀请固定为1次
        expiresAt: newInvitation.expiresAt || undefined,
        metadata: {}
      }

      const response = await fetch("/api/admin/invitation-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody)
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "发送邀请失败")
      }

      const result = await response.json()
      const inviteUrl = `${window.location.origin}/?code=${result.invitationCode.code}`
      
      toast.success("邀请发送成功", { description: `已为 ${newInvitation.emailAddress} 创建${getRoleLabel(newInvitation.role)}邀请` })

      // 复制邀请链接到剪贴板
      navigator.clipboard.writeText(inviteUrl)
      toast.success("邀请链接已复制", { description: "邀请链接已自动复制到剪贴板，请发送给被邀请用户" })

      // 重置表单
      setNewInvitation({ 
        emailAddress: "", 
        role: "developer", 
        maxUses: 1, 
        expiresAt: "" 
      })
      
      // 刷新数据
      refreshData()
    } catch (error) {
      toast.error("发送邀请失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setCreating(false)
    }
  }

  // 禁用邀请码
  const revokeInvitationCode = async (codeId: string, code: string) => {
    setRevoking(codeId)
    try {
      const response = await fetch(`/api/admin/invitation-codes/${codeId}`, {
        method: "DELETE"
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "禁用邀请码失败")
      }

      toast.success("邀请码已禁用", { description: `邀请码 ${code} 已被禁用` })

      // 刷新数据
      refreshData()
    } catch (error) {
      toast.error("禁用邀请码失败", { description: error instanceof Error ? error.message : "未知错误" })
    } finally {
      setRevoking(null)
    }
  }


  const getStatusIcon = (status: string) => {
    switch (status) {
      case "pending": return <Clock className="w-4 h-4 text-yellow-600" />
      case "accepted": return <CheckCircle className="w-4 h-4 text-green-600" />
      case "revoked": return <XCircle className="w-4 h-4 text-red-600" />
      default: return <Clock className="w-4 h-4 text-gray-600" />
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "pending": return "待接受"
      case "accepted": return "已接受"
      case "revoked": return "已撤销"
      default: return "未知"
    }
  }

  const getActionLabel = (action: string) => {
    switch (action) {
      case "invitation_sent": return "发送邀请"
      case "invitation_revoked": return "撤销邀请"
      case "user_signup_with_role": return "用户注册"
      default: return action
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center space-x-2">
              <UserPlus className="w-5 h-5" />
              <span>邀请管理</span>
            </CardTitle>
            <CardDescription>
              邀请新用户加入平台并分配相应角色
            </CardDescription>
          </div>
          <Button onClick={refreshData} disabled={loading} size="sm" variant="outline">
            {loading ? <InlineSpinner size="sm" /> : <RefreshCw className="w-4 h-4 mr-2" />}
            刷新
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="invite" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="invite">邀请用户</TabsTrigger>
            <TabsTrigger value="pending">已发送的邀请</TabsTrigger>
            <TabsTrigger value="history">邀请历史</TabsTrigger>
            <TabsTrigger value="invitation-codes">全部邀请码</TabsTrigger>
          </TabsList>

          {/* 邀请用户 */}
          <TabsContent value="invite" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">邀请用户</CardTitle>
                <CardDescription>
                  为特定用户创建个人邀请码，默认仅限使用1次
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2">
                    <label className="text-sm font-medium text-gray-700 mb-2 block">
                      用户邮箱地址 *
                    </label>
                    <Input
                      type="email"
                      placeholder="输入要邀请的用户邮箱地址..."
                      value={newInvitation.emailAddress}
                      onChange={(e) => {
                        const emailAddress = e.target.value
                        setNewInvitation(prev => ({ 
                          ...prev, 
                          emailAddress,
                          // 个人邀请固定为1次使用
                          maxUses: 1
                        }))
                      }}
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-2 block">
                      角色
                    </label>
                    <Select
                      value={newInvitation.role}
                      onValueChange={(value: Roles) => setNewInvitation(prev => ({ 
                        ...prev, 
                        role: value 
                      }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="developer">
                          <ErrorBoundary name="DeveloperRoleIcon">
                            <div className="flex items-center space-x-2">
                              {getRoleIcon("developer")}
                              <span>开发者</span>
                            </div>
                          </ErrorBoundary>
                        </SelectItem>
                        <SelectItem value="maintainer">
                          <ErrorBoundary name="MaintainerRoleIcon">
                            <div className="flex items-center space-x-2">
                              {getRoleIcon("maintainer")}
                              <span>运营同学</span>
                            </div>
                          </ErrorBoundary>
                        </SelectItem>
                        {isCreator && (
                          <SelectItem value="administrator">
                            <ErrorBoundary name="AdministratorRoleIcon">
                              <div className="flex items-center space-x-2">
                                {getRoleIcon("administrator")}
                                <span>管理员</span>
                              </div>
                            </ErrorBoundary>
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                
                <div>
                  <label className="text-sm font-medium text-gray-700 mb-2 block">
                    过期时间（可选）
                  </label>
                  <Input
                    type="datetime-local"
                    value={newInvitation.expiresAt || ''}
                    onChange={(e) => setNewInvitation(prev => ({ 
                      ...prev, 
                      expiresAt: e.target.value 
                    }))}
                    className="max-w-sm"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    不设置则永久有效，建议设置合理的过期时间
                  </p>
                </div>
                
                <Button 
                  onClick={createInvitation} 
                  disabled={creating || !newInvitation.emailAddress}
                  className="w-full"
                >
                  <Mail className="w-4 h-4 mr-2" />
                  {creating ? "发送中..." : "发送邀请"}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* 已发送的邀请 */}
          <TabsContent value="pending" className="space-y-4">
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>邀请码</TableHead>
                    <TableHead>受邀用户</TableHead>
                    <TableHead>角色</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>创建时间</TableHead>
                    <TableHead>操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invitationCodes.filter(code => code.target_contact).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-gray-500 py-8">
                        暂无已发送的个人邀请
                      </TableCell>
                    </TableRow>
                  ) : (
                    invitationCodes.filter(code => code.target_contact).map((code) => {
                      const isExpired = code.expires_at && new Date(code.expires_at) < new Date()
                      const isExhausted = code.current_uses >= code.max_uses
                      const isActive = code.is_active && !isExpired && !isExhausted

                      return (
                        <TableRow key={code.id}>
                          <TableCell className="font-medium font-mono">
                            <div className="flex items-center space-x-2">
                              <Ticket className="h-4 w-4 text-blue-500" />
                              <span>{code.code}</span>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  navigator.clipboard.writeText(`${window.location.origin}/?code=${code.code}`)
                                  toast("邀请链接已复制到剪贴板")
                                }}
                              >
                                <Copy className="h-3 w-3" />
                              </Button>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-2">
                              <Mail className="h-3 w-3 text-gray-500" />
                              <span>{code.target_contact}</span>
                              {code.current_uses > 0 && (
                                <Badge variant="secondary" className="text-xs">已使用</Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <ErrorBoundary name={`CodeRoleBadge-${code.id}`}>
                              <Badge className={getRoleColor(code.target_role)}>
                                {getRoleIcon(code.target_role)}
                                <span className="ml-1">{getRoleLabel(code.target_role)}</span>
                              </Badge>
                            </ErrorBoundary>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-2">
                              {isActive ? (
                                <CheckCircle className="h-4 w-4 text-green-500" />
                              ) : (
                                <XCircle className="h-4 w-4 text-red-500" />
                              )}
                              <span className="text-sm">
                                {!code.is_active ? '已禁用' : 
                                 isExpired ? '已过期' :
                                 isExhausted ? '已使用' : '待使用'}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="text-sm text-gray-600">
                              {formatDbTimestamp(code.created_at, "zh-CN")}
                              {code.expires_at && (
                                <div className="text-xs text-gray-500 mt-1">
                                  {formatDbTimestamp(code.expires_at, "zh-CN")}过期
                                </div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex space-x-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  navigator.clipboard.writeText(`${window.location.origin}/?code=${code.code}`)
                                  toast("邀请链接已复制到剪贴板")
                                }}
                                className="text-blue-600 hover:text-blue-700"
                              >
                                <Copy className="w-3 h-3 mr-1" />
                                复制
                              </Button>
                              {code.is_active && (
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      disabled={revoking === code.id}
                                      className="text-red-600 hover:text-red-700"
                                    >
                                      <X className="w-3 h-3 mr-1" />
                                      撤销
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <motion.div
                                      initial={{ opacity: 0 }}
                                      animate={{ opacity: 1 }}
                                      exit={{ opacity: 0 }}
                                      transition={{ duration: 0.2 }}
                                      style={{ backdropFilter: 'blur(10px)' }}
                                    >
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>确认撤销邀请</AlertDialogTitle>
                                        <AlertDialogDescription>
                                          您确定要撤销发送给 <strong>{code.target_contact}</strong> 的邀请吗？
                                          此操作不可撤销，已有的用户不会受到影响。
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>取消</AlertDialogCancel>
                                        <AlertDialogAction
                                          onClick={() => revokeInvitationCode(code.id, code.code)}
                                          className="bg-red-600 hover:bg-red-700"
                                        >
                                          确认撤销
                                        </AlertDialogAction>
                                      </AlertDialogFooter>
                                    </motion.div>
                                  </AlertDialogContent>
                                </AlertDialog>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* 邀请历史 */}
          <TabsContent value="history" className="space-y-4">
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>操作</TableHead>
                    <TableHead>邮箱/用户</TableHead>
                    <TableHead>角色</TableHead>
                    <TableHead>时间</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-gray-500 py-8">
                        暂无邀请历史记录
                      </TableCell>
                    </TableRow>
                  ) : (
                    history.map((record) => (
                      <TableRow key={record.id}>
                        <TableCell>
                          <div className="flex items-center space-x-2">
                            <History className="w-4 h-4 text-gray-600" />
                            <span>{getActionLabel(record.action_type)}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {record.details?.targetEmail || record.details?.newUser?.email || "N/A"}
                        </TableCell>
                        <TableCell>
                          {record.details?.targetRole && (
                            <ErrorBoundary name={`HistoryRoleBadge-${record.id}`}>
                              <Badge className={getRoleColor(record.details.targetRole)}>
                                {getRoleIcon(record.details.targetRole)}
                                <span className="ml-1">{getRoleLabel(record.details.targetRole)}</span>
                              </Badge>
                            </ErrorBoundary>
                          )}
                        </TableCell>
                        <TableCell>
                          {formatDbTimestamp(record.created_at, "zh-CN")}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* 邀请码管理 */}
          <TabsContent value="invitation-codes" className="space-y-4">
            <InvitationCodesManagement />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}