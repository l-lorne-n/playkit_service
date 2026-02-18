"use client"

import { useState, useEffect } from "react"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Textarea } from "@playkit/ui"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Alert, AlertDescription } from "@playkit/ui"
import { 
  Plus, 
  Ticket, 
  Copy, 
  Eye, 
  EyeOff, 
  Trash2, 
  Calendar,
  User,
  Mail,
  Phone,
  CheckCircle,
  XCircle,
  Clock,
  Users
} from "lucide-react"
import { toast } from "sonner"
import { formatDistanceToNow } from "date-fns"
import { zhCN } from "date-fns/locale"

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

interface InvitationCodeUse {
  id: string
  user_id: string
  user_email?: string
  user_phone?: string
  assigned_role: string
  used_at: string
  user_agent?: string
  ip_address?: string
}

export function InvitationCodesManagement() {
  const [codes, setCodes] = useState<InvitationCode[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreateDialog, setShowCreateDialog] = useState(false)
  const [selectedCode, setSelectedCode] = useState<InvitationCode | null>(null)
  const [codeUses, setCodeUses] = useState<InvitationCodeUse[]>([])
  const [showUsesDialog, setShowUsesDialog] = useState(false)

  // 创建表单状态
  const [createForm, setCreateForm] = useState({
    targetRole: 'developer' as const,
    targetContact: '',
    contactType: 'email' as const,
    maxUses: 1,
    expiresAt: '',
    metadata: {}
  })

  useEffect(() => {
    fetchCodes()
  }, [])

  const fetchCodes = async () => {
    try {
      const response = await fetch('/api/admin/invitation-codes')
      if (response.ok) {
        const data = await response.json()
        setCodes(data.codes)
      } else {
        toast.error('获取邀请码列表失败')
      }
    } catch (error) {
      console.error('获取邀请码失败:', error)
      toast.error('获取邀请码列表失败')
    } finally {
      setLoading(false)
    }
  }

  const handleCreateCode = async () => {
    try {
      const requestBody = {
        targetRole: createForm.targetRole,
        targetContact: createForm.targetContact || undefined,
        contactType: createForm.targetContact ? createForm.contactType : undefined,
        maxUses: createForm.maxUses,
        expiresAt: createForm.expiresAt || undefined,
        metadata: createForm.metadata
      }

      const response = await fetch('/api/admin/invitation-codes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody)
      })

      if (response.ok) {
        const data = await response.json()
        toast.success(`邀请码创建成功: ${data.invitationCode.code}`)
        setShowCreateDialog(false)
        setCreateForm({
          targetRole: 'developer',
          targetContact: '',
          contactType: 'email',
          maxUses: 1,
          expiresAt: '',
          metadata: {}
        })
        fetchCodes()
      } else {
        const errorData = await response.json()
        toast.error(errorData.error || '创建邀请码失败')
      }
    } catch (error) {
      console.error('创建邀请码失败:', error)
      toast.error('创建邀请码失败')
    }
  }

  const handleDeactivateCode = async (codeId: string) => {
    try {
      const response = await fetch(`/api/admin/invitation-codes/${codeId}`, {
        method: 'DELETE'
      })

      if (response.ok) {
        toast.success('邀请码已禁用')
        fetchCodes()
      } else {
        const errorData = await response.json()
        toast.error(errorData.error || '禁用邀请码失败')
      }
    } catch (error) {
      console.error('禁用邀请码失败:', error)
      toast.error('禁用邀请码失败')
    }
  }

  const handleViewUses = async (code: InvitationCode) => {
    setSelectedCode(code)
    try {
      const response = await fetch(`/api/admin/invitation-codes/${code.id}`)
      if (response.ok) {
        const data = await response.json()
        setCodeUses(data.uses)
      } else {
        toast.error('获取使用记录失败')
        setCodeUses([])
      }
    } catch (error) {
      console.error('获取使用记录失败:', error)
      toast.error('获取使用记录失败')
      setCodeUses([])
    }
    setShowUsesDialog(true)
  }

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    toast.success('已复制到剪贴板')
  }

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'developer':
        return 'bg-blue-100 text-blue-800 border-blue-200'
      case 'maintainer':
        return 'bg-green-100 text-green-800 border-green-200'
      case 'administrator':
        return 'bg-orange-100 text-orange-800 border-orange-200'
      case 'super_admin':
        return 'bg-red-100 text-red-800 border-red-200'
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  const getRoleDisplayName = (role: string) => {
    switch (role) {
      case 'developer': return '开发者'
      case 'maintainer': return '维护者'
      case 'administrator': return '管理员'
      case 'super_admin': return '超级管理员'
      default: return role
    }
  }

  const getContactTypeIcon = (type?: string) => {
    return type === 'email' ? <Mail className="h-3 w-3" /> : <Phone className="h-3 w-3" />
  }

  const isExpired = (expiresAt?: string) => {
    return expiresAt && new Date(expiresAt) < new Date()
  }

  const isExhausted = (code: InvitationCode) => {
    return code.current_uses >= code.max_uses
  }

  if (loading) {
    return <div className="flex justify-center py-8">加载中...</div>
  }

  return (
    <div className="space-y-6">
      {/* 创建邀请码按钮 */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-semibold">邀请码列表</h2>
          <p className="text-sm text-gray-600">共 {codes.length} 个邀请码</p>
        </div>
        <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              创建邀请码
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>创建新邀请码</DialogTitle>
              <DialogDescription>
                创建邀请码以允许用户快速获得开发者权限
              </DialogDescription>
            </DialogHeader>
            
            <div className="space-y-4">
              <div>
                <Label htmlFor="targetRole">目标角色</Label>
                <Select 
                  value={createForm.targetRole} 
                  onValueChange={(value: any) => setCreateForm({...createForm, targetRole: value})}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="developer">开发者</SelectItem>
                    <SelectItem value="maintainer">维护者</SelectItem>
                    <SelectItem value="administrator">管理员</SelectItem>
                    <SelectItem value="super_admin">超级管理员</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="targetContact">目标联系方式（可选）</Label>
                <div className="flex space-x-2">
                  <Select 
                    value={createForm.contactType} 
                    onValueChange={(value: any) => setCreateForm({...createForm, contactType: value})}
                  >
                    <SelectTrigger className="w-24">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="email">邮箱</SelectItem>
                      <SelectItem value="phone">手机</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    placeholder={createForm.contactType === 'email' ? '邮箱地址' : '手机号码'}
                    value={createForm.targetContact}
                    onChange={(e) => setCreateForm({...createForm, targetContact: e.target.value})}
                    className="flex-1"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="maxUses">最大使用次数</Label>
                <Input
                  type="number"
                  min="1"
                  value={createForm.maxUses}
                  onChange={(e) => setCreateForm({...createForm, maxUses: parseInt(e.target.value) || 1})}
                />
              </div>

              <div>
                <Label htmlFor="expiresAt">过期时间（可选）</Label>
                <Input
                  type="datetime-local"
                  value={createForm.expiresAt}
                  onChange={(e) => setCreateForm({...createForm, expiresAt: e.target.value})}
                />
              </div>
            </div>

            <div className="flex justify-end space-x-2 mt-6">
              <Button variant="outline" onClick={() => setShowCreateDialog(false)}>
                取消
              </Button>
              <Button onClick={handleCreateCode}>
                创建邀请码
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* 邀请码列表 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {codes.map((code) => (
          <Card key={code.id} className="relative">
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between">
                <div className="flex items-center space-x-2">
                  <Ticket className="h-5 w-5 text-blue-500" />
                  <CardTitle className="text-lg font-mono">{code.code}</CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => copyToClipboard(code.code)}
                  >
                    <Copy className="h-3 w-3" />
                  </Button>
                </div>
                <Badge className={`text-xs ${getRoleBadgeColor(code.target_role)}`}>
                  {getRoleDisplayName(code.target_role)}
                </Badge>
              </div>
            </CardHeader>
            
            <CardContent className="space-y-3">
              {/* 状态指示器 */}
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  {code.is_active && !isExpired(code.expires_at) && !isExhausted(code) ? (
                    <CheckCircle className="h-4 w-4 text-green-500" />
                  ) : (
                    <XCircle className="h-4 w-4 text-red-500" />
                  )}
                  <span className="text-sm">
                    {!code.is_active ? '已禁用' : 
                     isExpired(code.expires_at) ? '已过期' :
                     isExhausted(code) ? '已用完' : '有效'}
                  </span>
                </div>
                
                <div className="text-sm text-gray-500">
                  {code.current_uses}/{code.max_uses} 次
                </div>
              </div>

              {/* 联系方式 */}
              {code.target_contact && (
                <div className="flex items-center space-x-2 text-sm text-gray-600">
                  {getContactTypeIcon(code.contact_type)}
                  <span>{code.target_contact}</span>
                </div>
              )}

              {/* 过期时间 */}
              {code.expires_at && (
                <div className="flex items-center space-x-2 text-sm text-gray-600">
                  <Calendar className="h-3 w-3" />
                  <span>
                    {formatDistanceToNow(new Date(code.expires_at), { 
                      addSuffix: true, 
                      locale: zhCN 
                    })}过期
                  </span>
                </div>
              )}

              {/* 创建时间 */}
              <div className="flex items-center space-x-2 text-sm text-gray-500">
                <Clock className="h-3 w-3" />
                <span>
                  {formatDistanceToNow(new Date(code.created_at), { 
                    addSuffix: true, 
                    locale: zhCN 
                  })}创建
                </span>
              </div>

              {/* 操作按钮 */}
              <div className="flex space-x-2 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleViewUses(code)}
                >
                  <Users className="h-3 w-3 mr-1" />
                  使用记录
                </Button>
                
                {code.is_active && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDeactivateCode(code.id)}
                  >
                    <Trash2 className="h-3 w-3 mr-1" />
                    禁用
                  </Button>
                )}
              </div>

              {/* 邀请链接 */}
              <div className="pt-2 border-t">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-500">邀请链接:</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => copyToClipboard(`${window.location.origin}/?code=${code.code}`)}
                  >
                    <Copy className="h-3 w-3" />
                  </Button>
                </div>
                <code className="text-xs bg-gray-100 p-1 rounded block mt-1 truncate">
                  {window.location.origin}/?code={code.code}
                </code>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 使用记录对话框 */}
      <Dialog open={showUsesDialog} onOpenChange={setShowUsesDialog}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>邀请码使用记录</DialogTitle>
            <DialogDescription>
              邀请码 {selectedCode?.code} 的使用记录
            </DialogDescription>
          </DialogHeader>
          
          <div className="max-h-96 overflow-y-auto">
            {codeUses.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                暂无使用记录
              </div>
            ) : (
              <div className="space-y-2">
                {codeUses.map((use) => (
                  <Card key={use.id}>
                    <CardContent className="p-4">
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                        <div>
                          <span className="font-medium text-gray-700">用户ID:</span>
                          <div className="font-mono">{use.user_id}</div>
                        </div>
                        <div>
                          <span className="font-medium text-gray-700">联系方式:</span>
                          <div>{use.user_email || use.user_phone || '未提供'}</div>
                        </div>
                        <div>
                          <span className="font-medium text-gray-700">分配角色:</span>
                          <Badge className={`text-xs ${getRoleBadgeColor(use.assigned_role)}`}>
                            {getRoleDisplayName(use.assigned_role)}
                          </Badge>
                        </div>
                        <div>
                          <span className="font-medium text-gray-700">使用时间:</span>
                          <div>
                            {formatDistanceToNow(new Date(use.used_at), { 
                              addSuffix: true, 
                              locale: zhCN 
                            })}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}