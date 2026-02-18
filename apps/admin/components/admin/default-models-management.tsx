"use client"

import { useState, useEffect } from "react"
import { Button } from "@playkit/ui"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@playkit/ui"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@playkit/ui"
import { toast } from "sonner"
import { Sparkles, Plus, Trash2, Edit, ArrowRight, Code, Loader2, Layers, Zap } from "lucide-react"
import { ModelIcon } from "@/components/shared/model-icon"
import type { DefaultModelMapping, PlatformModelTemplate } from "@playkit/db"

export function DefaultModelsManagement() {
  const [mappings, setMappings] = useState<DefaultModelMapping[]>([])
  const [templates, setTemplates] = useState<PlatformModelTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [creatingLoading, setCreatingLoading] = useState(false)
  
  // State for editing
  const [editingMapping, setEditingMapping] = useState<DefaultModelMapping | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  // State for deleting
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [itemToDelete, setItemToDelete] = useState<{ id: string, name: string } | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const [form, setForm] = useState({
    virtualName: '',
    templateName: '',
    reason: ''
  })

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    setLoading(true)
    await Promise.all([loadMappings(), loadTemplates()])
    setLoading(false)
  }

  async function loadMappings() {
    try {
      const res = await fetch('/api/admin/default-models')
      if (res.ok) {
        const data = await res.json()
        setMappings(data)
      } else {
        toast.error('加载默认模型失败')
      }
    } catch (error) {
      console.error('Failed to load mappings:', error)
      toast.error('加载默认模型失败')
    }
  }

  async function loadTemplates() {
    try {
      const res = await fetch('/api/admin/platform-models')
      if (res.ok) {
        const data = await res.json()
        setTemplates(data)
      } else {
        toast.error('加载模板列表失败')
      }
    } catch (error) {
      console.error('Failed to load templates:', error)
      toast.error('加载模板列表失败')
    }
  }

  async function handleCreate() {
    if (!form.virtualName || !form.templateName) {
      toast.error('请填写必填字段')
      return
    }

    setCreatingLoading(true)
    try {
      const res = await fetch('/api/admin/default-models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      })

      if (res.ok) {
        toast.success('默认模型创建成功')
        setIsCreating(false)
        setForm({ virtualName: '', templateName: '', reason: '' })
        await loadMappings()
      } else {
        const error = await res.json()
        toast.error(error.error || '创建失败')
      }
    } catch (error) {
      console.error('Failed to create mapping:', error)
      toast.error('创建失败')
    } finally {
      setCreatingLoading(false)
    }
  }

  async function handleUpdateTemplate(rerouteId: string, newTemplateName: string) {
    setUpdatingId(rerouteId)
    try {
      const res = await fetch(`/api/admin/default-models/${rerouteId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newTemplateName })
      })

      if (res.ok) {
        toast.success('模板切换成功')
        setEditingMapping(null)
        await loadMappings()
      } else {
        const error = await res.json()
        toast.error(error.error || '切换失败')
      }
    } catch (error) {
      console.error('Failed to update mapping:', error)
      toast.error('切换失败')
    } finally {
      setUpdatingId(null)
    }
  }

  function initiateDelete(rerouteId: string, virtualName: string) {
    setItemToDelete({ id: rerouteId, name: virtualName })
    setDeleteDialogOpen(true)
  }

  async function confirmDelete() {
    if (!itemToDelete) return

    setDeletingId(itemToDelete.id)
    try {
      const res = await fetch(`/api/admin/default-models/${itemToDelete.id}`, {
        method: 'DELETE'
      })

      if (res.ok) {
        toast.success('删除成功')
        await loadMappings()
        setDeleteDialogOpen(false)
        setItemToDelete(null)
      } else {
        const error = await res.json()
        toast.error(error.error || '删除失败')
      }
    } catch (error) {
      console.error('Failed to delete mapping:', error)
      toast.error('删除失败')
    } finally {
      setDeletingId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-yellow-500" />
            默认模型管理
          </h2>
          <p className="text-muted-foreground mt-1">
            配置SDK中使用的虚拟模型名称。如果指向的模型属于模型组，将自动启用多Provider负载均衡和故障转移。
          </p>
        </div>
        <Dialog open={isCreating} onOpenChange={setIsCreating}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              创建默认模型
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>创建默认模型映射</DialogTitle>
              <DialogDescription>
                设置一个虚拟模型名称，开发者可在SDK中使用此名称调用模型。
                选择属于模型组的模型可获得自动故障转移能力。
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="virtualName">SDK虚拟名称 *</Label>
                <Input
                  id="virtualName"
                  placeholder="例如: chat-model, image-model, transcribe-model"
                  value={form.virtualName}
                  onChange={(e) => setForm({ ...form, virtualName: e.target.value })}
                />
                <p className="text-sm text-muted-foreground">
                  开发者在SDK中使用的模型名称，建议使用语义化命名
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="templateName">指向的模型 *</Label>
                <Select
                  value={form.templateName}
                  onValueChange={(value) => setForm({ ...form, templateName: value })}
                >
                  <SelectTrigger id="templateName">
                    <SelectValue placeholder="选择模型..." />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.map(t => (
                      <SelectItem key={t.id} value={t.model_name}>
                        <div className="flex items-center gap-2">
                          <span>{t.model_name}</span>
                          {t.group_id ? (
                            <Badge variant="default" className="text-xs bg-green-600">
                              <Layers className="h-3 w-3 mr-1" />
                              模型组
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs">
                              {t.provider}
                            </Badge>
                          )}
                          <span className="text-muted-foreground text-xs">
                            → {t.corresponding_model_name}
                          </span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-sm text-muted-foreground">
                  带有 <Badge variant="default" className="text-xs bg-green-600 mx-1"><Layers className="h-3 w-3 mr-1" />模型组</Badge> 标记的模型支持多Provider自动故障转移
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="reason">说明（可选）</Label>
                <Input
                  id="reason"
                  placeholder="例如: 默认文本对话模型"
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                />
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setIsCreating(false)} disabled={creatingLoading}>
                  取消
                </Button>
                <Button onClick={handleCreate} disabled={creatingLoading}>
                  {creatingLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  创建
                </Button>
              </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* 默认模型列表 */}
      {mappings.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <div className="flex flex-col items-center gap-3">
              <Sparkles className="h-12 w-12 text-muted-foreground/50" />
              <p className="text-muted-foreground">暂无默认模型</p>
              <p className="text-sm text-muted-foreground">
                点击上方按钮创建第一个默认模型
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {mappings.map(mapping => (
            <Card key={mapping.rerouteId} className="relative hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Badge variant="secondary" className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400">
                    <Sparkles className="h-3 w-3 mr-1" />
                    默认模型
                  </Badge>
                  <ModelIcon
                    provider={mapping.template.provider}
                    iconUrl={mapping.template.icon}
                    className="h-8 w-8"
                  />
                </div>
                <CardTitle className="text-lg font-mono mt-2 flex items-center gap-2">
                  <Code className="h-4 w-4" />
                  {mapping.virtualName}
                </CardTitle>
                <CardDescription>
                  {mapping.template.model_type === 'text' && '文本对话模型'}
                  {mapping.template.model_type === 'image' && '图像生成模型'}
                  {mapping.template.model_type === 'transcription' && '语音转录模型'}
                  {mapping.template.model_type === '3d' && '3D生成模型'}
                  {/* 如果类型不匹配，显示实际类型 */}
                  {mapping.template.model_type && !['text', 'image', 'transcription', '3d'].includes(mapping.template.model_type) && mapping.template.model_type}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* 当前映射 */}
                <div className="space-y-2">
                  <div className="text-sm font-medium flex items-center gap-2">
                    当前指向
                    {mapping.template.group_id ? (
                      <Badge variant="default" className="text-xs bg-green-600">
                        <Layers className="h-3 w-3 mr-1" />
                        模型组
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs">
                        单一Provider
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2 p-2 bg-muted rounded">
                    <ArrowRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{mapping.templateName}</div>
                      <div className="text-sm text-muted-foreground truncate flex items-center gap-1">
                        <span className="opacity-70">{mapping.template.provider}</span>
                        <span>→</span>
                        <span>{mapping.template.corresponding_model_name}</span>
                      </div>
                    </div>
                  </div>
                  {mapping.template.group_id && (
                    <div className="text-xs text-green-600 flex items-center gap-1">
                      <Zap className="h-3 w-3" />
                      支持多Provider负载均衡和自动故障转移
                    </div>
                  )}
                </div>

                {/* 切换模板 */}
                {editingMapping?.rerouteId === mapping.rerouteId ? (
                  <div className="space-y-2">
                    <Label>切换到新模板</Label>
                    <Select
                      disabled={updatingId === mapping.rerouteId}
                      onValueChange={(value) => {
                        handleUpdateTemplate(mapping.rerouteId, value)
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="选择新模板..." />
                      </SelectTrigger>
                      <SelectContent>
                        {templates.map(t => (
                          <SelectItem key={t.id} value={t.model_name}>
                            <div className="flex items-center gap-2">
                              <span>{t.model_name}</span>
                              {t.group_id ? (
                                <Badge variant="default" className="text-xs bg-green-600">
                                  <Layers className="h-3 w-3 mr-1" />
                                  模型组
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-xs">
                                  {t.provider}
                                </Badge>
                              )}
                              <span className="text-muted-foreground text-xs">
                                → {t.corresponding_model_name}
                              </span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="flex justify-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingMapping(null)}
                        disabled={!!updatingId}
                      >
                        取消
                      </Button>
                      {updatingId === mapping.rerouteId && (
                         <Button size="sm" disabled variant="ghost">
                           <Loader2 className="h-4 w-4 animate-spin" />
                         </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => setEditingMapping(mapping)}
                      disabled={!!updatingId || !!deletingId}
                    >
                      <Edit className="h-3 w-3 mr-1" />
                      切换模板
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => initiateDelete(mapping.rerouteId, mapping.virtualName)}
                      disabled={!!updatingId || !!deletingId}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* 统计信息 */}
      {mappings.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold">{mappings.length}</div>
              <p className="text-sm text-muted-foreground">默认模型总数</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-green-600">
                {mappings.filter(m => m.template.group_id).length}
              </div>
              <p className="text-sm text-muted-foreground flex items-center gap-1">
                <Layers className="h-3 w-3" />
                支持故障转移
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold">
                {mappings.filter(m => m.template.model_type === 'text').length}
              </div>
              <p className="text-sm text-muted-foreground">文本模型</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold">
                {mappings.filter(m => m.template.model_type === 'image').length}
              </div>
              <p className="text-sm text-muted-foreground">图像模型</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold">
                {mappings.filter(m => m.template.model_type === '3d').length}
              </div>
              <p className="text-sm text-muted-foreground">3D生成模型</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* 删除确认对话框 */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除?</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除默认模型 "{itemToDelete?.name}" 吗？
              <br className="my-2" />
              <span className="text-destructive font-medium">警告：</span> 删除后，SDK将无法再使用此虚拟名称调用模型，可能会导致线上应用报错。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!deletingId}>取消</AlertDialogCancel>
            <AlertDialogAction 
              onClick={(e) => {
                e.preventDefault()
                confirmDelete()
              }}
              disabled={!!deletingId}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingId ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  删除中...
                </>
              ) : (
                "确认删除"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
