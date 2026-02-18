"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Textarea } from "@playkit/ui"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@playkit/ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@playkit/ui"
import { Switch } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Plus, Edit, Trash2, TestTube, Key, Shield, AlertTriangle, CheckCircle, XCircle, ArrowRight } from "lucide-react"
import { toast } from "sonner"
import { PREDEFINED_PROVIDERS } from "@/lib/provider-definitions"
import { formatDbTimestamp, formatDbDate } from "@/lib/date-utils"

interface ProviderKey {
  id: string
  provider: string
  key_name: string
  description: string
  encrypted_api_key: string
  is_active: boolean
  usage_count: number
  consecutive_errors: number
  last_used_at: string | null
  last_success_at: string | null
  last_error_at: string | null
  expires_at: string | null
  created_at: string
  updated_at: string
}

interface TemplateUsingKey {
  id: string
  model_name: string
  corresponding_model_name: string
  provider: string
  is_active: boolean
}

// 从provider定义中生成选项列表
const PROVIDER_OPTIONS = Object.entries(PREDEFINED_PROVIDERS).map(([key, provider]) => ({
  value: key,
  label: provider.name
}))

export function KeyVaultManagement() {
  const [keys, setKeys] = useState<ProviderKey[]>([])
  const [loading, setLoading] = useState(true)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [migrateDialogOpen, setMigrateDialogOpen] = useState(false)
  const [selectedKey, setSelectedKey] = useState<ProviderKey | null>(null)
  const [templatesUsingKey, setTemplatesUsingKey] = useState<TemplateUsingKey[]>([])
  const [targetKeyId, setTargetKeyId] = useState<string>("")
  const [migrating, setMigrating] = useState(false)

  // 表单状态
  const [formData, setFormData] = useState({
    provider: "",
    keyName: "",
    description: "",
    apiKey: "",
    isActive: true,
    expiresAt: ""
  })

  // 加载数据
  const loadData = async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/admin/key-vault")
      if (response.ok) {
        const keysData = await response.json()
        setKeys(keysData)
      }
    } catch (error) {
      console.error("Failed to load key vault data:", error)
      toast.error("加载数据失败")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  // 创建密钥
  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault()

    try {
      const response = await fetch("/api/admin/key-vault", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: formData.provider,
          keyName: formData.keyName,
          description: formData.description,
          apiKey: formData.apiKey,
          expiresAt: formData.expiresAt || null
        })
      })

      if (response.ok) {
        toast.success("密钥创建成功")
        setCreateDialogOpen(false)
        resetForm()
        loadData()
      } else {
        const error = await response.json()
        toast.error(error.error || "创建失败")
      }
    } catch (error) {
      console.error("Failed to create key:", error)
      toast.error("创建失败")
    }
  }

  // 更新密钥
  const handleUpdateKey = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedKey) return

    try {
      const response = await fetch(`/api/admin/key-vault/${selectedKey.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keyName: formData.keyName,
          description: formData.description,
          apiKey: formData.apiKey || undefined,
          isActive: formData.isActive,
          expiresAt: formData.expiresAt || null
        })
      })

      if (response.ok) {
        toast.success("密钥更新成功")
        setEditDialogOpen(false)
        resetForm()
        setSelectedKey(null)
        loadData()
      } else {
        const error = await response.json()
        toast.error(error.error || "更新失败")
      }
    } catch (error) {
      console.error("Failed to update key:", error)
      toast.error("更新失败")
    }
  }

  // 尝试删除密钥
  const handleDeleteKey = async () => {
    if (!selectedKey) return

    try {
      const response = await fetch(`/api/admin/key-vault/${selectedKey.id}`, {
        method: "DELETE"
      })

      if (response.ok) {
        toast.success("密钥删除成功")
        setDeleteDialogOpen(false)
        setSelectedKey(null)
        loadData()
      } else {
        const error = await response.json()
        // 如果删除失败是因为有模板在使用，显示迁移对话框
        if (error.templatesUsingKey && error.templatesUsingKey.length > 0) {
          setTemplatesUsingKey(error.templatesUsingKey)
          setDeleteDialogOpen(false)
          setMigrateDialogOpen(true)
        } else {
          toast.error(error.error || "删除失败")
        }
      }
    } catch (error) {
      console.error("Failed to delete key:", error)
      toast.error("删除失败")
    }
  }

  // 执行迁移并删除
  const handleMigrateAndDelete = async () => {
    if (!selectedKey || !targetKeyId) return

    setMigrating(true)
    try {
      // 执行迁移
      const migrateResponse = await fetch(`/api/admin/key-vault/${selectedKey.id}/migrate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetKeyId })
      })

      if (!migrateResponse.ok) {
        const error = await migrateResponse.json()
        toast.error(error.error || "迁移失败")
        return
      }

      const migrateResult = await migrateResponse.json()
      toast.success(`已迁移 ${migrateResult.migratedCount} 个模板`)

      // 迁移成功后删除原密钥
      const deleteResponse = await fetch(`/api/admin/key-vault/${selectedKey.id}`, {
        method: "DELETE"
      })

      if (deleteResponse.ok) {
        toast.success("密钥删除成功")
        setMigrateDialogOpen(false)
        setSelectedKey(null)
        setTargetKeyId("")
        setTemplatesUsingKey([])
        loadData()
      } else {
        const error = await deleteResponse.json()
        toast.error(error.error || "删除失败")
      }
    } catch (error) {
      console.error("Failed to migrate and delete:", error)
      toast.error("操作失败")
    } finally {
      setMigrating(false)
    }
  }

  // 测试密钥
  const handleTestKey = async (key: ProviderKey) => {
    try {
      toast.loading("正在测试密钥...", { id: `test-${key.id}` })

      const response = await fetch(`/api/admin/key-vault/${key.id}/test`, {
        method: "POST"
      })

      if (response.ok) {
        const result = await response.json()
        if (result.success) {
          const modelInfo = result.testedModel ? ` (模型: ${result.testedModel})` : ''
          toast.success(`密钥测试成功${modelInfo} - ${result.responseTime}ms`, { id: `test-${key.id}` })
        } else {
          const modelInfo = result.testedModel ? ` (测试模型: ${result.testedModel})` : ''
          toast.error(`密钥测试失败${modelInfo}: ${result.error}`, { id: `test-${key.id}` })
        }
      } else {
        toast.error("测试失败", { id: `test-${key.id}` })
      }

      loadData()
    } catch (error) {
      console.error("Failed to test key:", error)
      toast.error("测试失败", { id: `test-${key.id}` })
    }
  }

  // 重置表单
  const resetForm = () => {
    setFormData({
      provider: "",
      keyName: "",
      description: "",
      apiKey: "",
      isActive: true,
      expiresAt: ""
    })
  }

  // 打开编辑对话框
  const openEditDialog = (key: ProviderKey) => {
    setSelectedKey(key)
    setFormData({
      provider: key.provider,
      keyName: key.key_name,
      description: key.description,
      apiKey: "",
      isActive: key.is_active,
      expiresAt: key.expires_at ? new Date(key.expires_at).toISOString().slice(0, 16) : ""
    })
    setEditDialogOpen(true)
  }

  // 格式化时间
  const formatTime = (dateString: string | null) => {
    if (!dateString) return "从未"
    return formatDbTimestamp(dateString, "zh-CN")
  }

  // 获取密钥状态颜色
  const getKeyStatusColor = (key: ProviderKey) => {
    if (!key.is_active) return "gray"
    if (key.consecutive_errors > 3) return "red"
    if (key.consecutive_errors > 0) return "yellow"
    return "green"
  }

  // 获取密钥状态文本
  const getKeyStatusText = (key: ProviderKey) => {
    if (!key.is_active) return "已禁用"
    if (key.consecutive_errors > 3) return "错误过多"
    if (key.consecutive_errors > 0) return "有错误"
    return "正常"
  }

  // 获取密钥过期状态
  const getKeyExpiryStatus = (key: ProviderKey) => {
    if (!key.expires_at) {
      return { status: 'valid' as const }
    }

    const expiryDate = new Date(key.expires_at)
    const now = new Date()
    const diffTime = expiryDate.getTime() - now.getTime()
    const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

    if (daysRemaining <= 0) {
      return {
        status: 'expired' as const,
        daysRemaining: 0,
        message: '密钥已过期'
      }
    } else if (daysRemaining <= 15) {
      return {
        status: 'warning' as const,
        daysRemaining,
        message: `密钥将在 ${daysRemaining} 天后过期`
      }
    } else {
      return {
        status: 'valid' as const,
        daysRemaining,
        message: `密钥将在 ${daysRemaining} 天后过期`
      }
    }
  }

  // 格式化过期日期
  const formatExpiryDate = (dateString: string | null) => {
    if (!dateString) return "永不过期"
    return formatDbDate(dateString, "zh-CN")
  }

  // 获取同一provider的其他密钥（用于迁移选择）
  const getOtherKeysForProvider = (provider: string, excludeId: string) => {
    return keys.filter(k => k.provider === provider && k.id !== excludeId && k.is_active)
  }

  return (
    <div className="space-y-6">
      {/* 顶部操作栏 */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
          <div>
            <CardTitle className="flex items-center space-x-2">
              <Shield className="w-5 h-5" />
              <span>密钥库管理</span>
            </CardTitle>
            <CardDescription>统一管理所有Provider的API密钥</CardDescription>
          </div>
          <Button onClick={() => setCreateDialogOpen(true)}>
            <Plus className="w-4 h-4 mr-2" />
            添加密钥
          </Button>
        </CardHeader>

        <CardContent>
          {/* 密钥列表 */}
          <Card>
            <CardHeader>
              <CardTitle>密钥列表</CardTitle>
              <CardDescription>管理所有API密钥</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="text-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
                  <p className="text-gray-600 mt-2">加载中...</p>
                </div>
              ) : keys.length === 0 ? (
                <div className="text-center py-8">
                  <Key className="w-12 h-12 text-gray-400 mx-auto mb-2" />
                  <p className="text-gray-600">暂无密钥</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Provider</TableHead>
                      <TableHead>密钥名称</TableHead>
                      <TableHead>描述</TableHead>
                      <TableHead>状态</TableHead>
                      <TableHead>有效期</TableHead>
                      <TableHead>使用次数</TableHead>
                      <TableHead>错误次数</TableHead>
                      <TableHead>最后使用</TableHead>
                      <TableHead>操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {keys.map((key) => {
                      const expiryStatus = getKeyExpiryStatus(key)
                      return (
                        <TableRow key={key.id}>
                          <TableCell className="font-medium capitalize">{key.provider}</TableCell>
                          <TableCell>{key.key_name}</TableCell>
                          <TableCell className="max-w-xs truncate">{key.description}</TableCell>
                          <TableCell>
                            <div className="flex flex-col space-y-1">
                              <Badge
                                variant={getKeyStatusColor(key) === "green" ? "default" : "secondary"}
                                className={`${
                                  getKeyStatusColor(key) === "green" ? "bg-green-100 text-green-800" :
                                  getKeyStatusColor(key) === "yellow" ? "bg-yellow-100 text-yellow-800" :
                                  getKeyStatusColor(key) === "red" ? "bg-red-100 text-red-800" :
                                  "bg-gray-100 text-gray-800"
                                }`}
                              >
                                {getKeyStatusText(key)}
                              </Badge>
                              {expiryStatus.status === 'warning' && (
                                <Badge variant="secondary" className="bg-amber-100 text-amber-800">
                                  <AlertTriangle className="w-3 h-3 mr-1" />
                                  {expiryStatus.daysRemaining}天过期
                                </Badge>
                              )}
                              {expiryStatus.status === 'expired' && (
                                <Badge variant="destructive" className="bg-red-100 text-red-800">
                                  <XCircle className="w-3 h-3 mr-1" />
                                  已过期
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-sm">
                            <div className="flex flex-col">
                              <span>{formatExpiryDate(key.expires_at)}</span>
                              {expiryStatus.message && expiryStatus.status !== 'valid' && (
                                <span className={`text-xs ${
                                  expiryStatus.status === 'expired' ? 'text-red-600' : 'text-amber-600'
                                }`}>
                                  {expiryStatus.message}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>{key.usage_count.toLocaleString()}</TableCell>
                          <TableCell>
                            {key.consecutive_errors > 0 ? (
                              <span className="text-red-600">{key.consecutive_errors}</span>
                            ) : (
                              <span className="text-gray-600">0</span>
                            )}
                          </TableCell>
                          <TableCell className="text-sm">{formatTime(key.last_used_at)}</TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleTestKey(key)}
                                className="h-8 w-8 p-0"
                              >
                                <TestTube className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEditDialog(key)}
                                className="h-8 w-8 p-0"
                              >
                                <Edit className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setSelectedKey(key)
                                  setDeleteDialogOpen(true)
                                }}
                                className="h-8 w-8 p-0 text-red-600 hover:text-red-700"
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </CardContent>
      </Card>

      {/* 创建密钥对话框 */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>添加新密钥</DialogTitle>
            <DialogDescription>为指定Provider添加新的API密钥</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateKey} className="space-y-4">
            <div>
              <Label htmlFor="provider">Provider</Label>
              <Select value={formData.provider} onValueChange={(value) => setFormData(prev => ({ ...prev, provider: value }))}>
                <SelectTrigger>
                  <SelectValue placeholder="选择Provider" />
                </SelectTrigger>
                <SelectContent>
                  {PROVIDER_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="keyName">密钥名称</Label>
              <Input
                id="keyName"
                value={formData.keyName}
                onChange={(e) => setFormData(prev => ({ ...prev, keyName: e.target.value }))}
                placeholder="例如: primary, backup, test"
                required
              />
            </div>
            <div>
              <Label htmlFor="description">描述</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                placeholder="密钥用途描述..."
              />
            </div>
            <div>
              <Label htmlFor="apiKey">API密钥</Label>
              <Input
                id="apiKey"
                type="password"
                value={formData.apiKey}
                onChange={(e) => setFormData(prev => ({ ...prev, apiKey: e.target.value }))}
                placeholder="输入API密钥..."
                required
              />
            </div>
            <div>
              <Label htmlFor="expiresAt">有效期 (可选)</Label>
              <Input
                id="expiresAt"
                type="datetime-local"
                value={formData.expiresAt}
                onChange={(e) => setFormData(prev => ({ ...prev, expiresAt: e.target.value }))}
                placeholder="留空表示永不过期"
              />
              <p className="text-xs text-gray-500 mt-1">留空表示永不过期，到期前15天会显示警告</p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>
                取消
              </Button>
              <Button type="submit">创建密钥</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 编辑密钥对话框 */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>编辑密钥</DialogTitle>
            <DialogDescription>修改密钥信息和设置</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateKey} className="space-y-4">
            <div>
              <Label htmlFor="editKeyName">密钥名称</Label>
              <Input
                id="editKeyName"
                value={formData.keyName}
                onChange={(e) => setFormData(prev => ({ ...prev, keyName: e.target.value }))}
                required
              />
            </div>
            <div>
              <Label htmlFor="editDescription">描述</Label>
              <Textarea
                id="editDescription"
                value={formData.description}
                onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="editApiKey">新API密钥 (留空保持不变)</Label>
              <Input
                id="editApiKey"
                type="password"
                value={formData.apiKey}
                onChange={(e) => setFormData(prev => ({ ...prev, apiKey: e.target.value }))}
                placeholder="留空保持现有密钥..."
              />
            </div>
            <div>
              <Label htmlFor="editExpiresAt">有效期 (可选)</Label>
              <Input
                id="editExpiresAt"
                type="datetime-local"
                value={formData.expiresAt}
                onChange={(e) => setFormData(prev => ({ ...prev, expiresAt: e.target.value }))}
                placeholder="留空表示永不过期"
              />
              <p className="text-xs text-gray-500 mt-1">留空表示永不过期，到期前15天会显示警告</p>
            </div>
            <div className="flex items-center space-x-2">
              <Switch
                id="editIsActive"
                checked={formData.isActive}
                onCheckedChange={(checked) => setFormData(prev => ({ ...prev, isActive: checked }))}
              />
              <Label htmlFor="editIsActive">启用此密钥</Label>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditDialogOpen(false)}>
                取消
              </Button>
              <Button type="submit">更新密钥</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 删除确认对话框 */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>
              您确定要删除密钥 "{selectedKey?.provider}:{selectedKey?.key_name}" 吗？
              <br />
              <strong className="text-red-600">此操作不可撤销。如果有平台模型正在使用此密钥，系统将提示您迁移到其他密钥。</strong>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteKey} className="bg-red-600 hover:bg-red-700">
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 迁移对话框 */}
      <Dialog open={migrateDialogOpen} onOpenChange={(open) => {
        if (!open) {
          setMigrateDialogOpen(false)
          setTargetKeyId("")
          setTemplatesUsingKey([])
        }
      }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center space-x-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              <span>密钥正在被使用</span>
            </DialogTitle>
            <DialogDescription>
              以下 {templatesUsingKey.length} 个平台模型模板正在使用此密钥，请选择一个新密钥进行迁移后再删除。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* 使用此密钥的模板列表 */}
            <div className="max-h-48 overflow-y-auto border rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>模型名称</TableHead>
                    <TableHead>实际模型</TableHead>
                    <TableHead>状态</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templatesUsingKey.map((template) => (
                    <TableRow key={template.id}>
                      <TableCell className="font-medium">{template.model_name}</TableCell>
                      <TableCell className="text-gray-600">{template.corresponding_model_name}</TableCell>
                      <TableCell>
                        <Badge variant={template.is_active ? "default" : "secondary"}>
                          {template.is_active ? "活跃" : "停用"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* 迁移目标选择 */}
            <div className="space-y-2">
              <Label>选择迁移目标密钥</Label>
              {selectedKey && getOtherKeysForProvider(selectedKey.provider, selectedKey.id).length > 0 ? (
                <Select value={targetKeyId} onValueChange={setTargetKeyId}>
                  <SelectTrigger>
                    <SelectValue placeholder="选择目标密钥..." />
                  </SelectTrigger>
                  <SelectContent>
                    {getOtherKeysForProvider(selectedKey.provider, selectedKey.id).map((key) => (
                      <SelectItem key={key.id} value={key.id}>
                        <div className="flex items-center space-x-2">
                          <span>{key.key_name}</span>
                          {key.description && (
                            <span className="text-gray-500">- {key.description}</span>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-sm">
                  <AlertTriangle className="w-4 h-4 inline-block mr-2" />
                  没有其他可用的 {selectedKey?.provider} 密钥。请先添加一个新密钥，或手动更新模型模板的密钥配置。
                </div>
              )}
            </div>

            {/* 迁移说明 */}
            {targetKeyId && (
              <div className="flex items-center space-x-2 text-sm text-gray-600 bg-gray-50 p-3 rounded-lg">
                <span>{selectedKey?.key_name}</span>
                <ArrowRight className="w-4 h-4" />
                <span>{keys.find(k => k.id === targetKeyId)?.key_name}</span>
                <span className="text-gray-400">({templatesUsingKey.length} 个模板)</span>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setMigrateDialogOpen(false)
                setTargetKeyId("")
                setTemplatesUsingKey([])
              }}
            >
              取消
            </Button>
            <Button
              onClick={handleMigrateAndDelete}
              disabled={!targetKeyId || migrating}
              className="bg-red-600 hover:bg-red-700"
            >
              {migrating ? "迁移中..." : "迁移并删除"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
