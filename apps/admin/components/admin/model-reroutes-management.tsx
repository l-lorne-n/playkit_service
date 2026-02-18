"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@playkit/ui"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Plus, RefreshCw, Edit2, Trash2, Power, Check, ChevronsUpDown } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Textarea } from "@playkit/ui"
import { Switch } from "@playkit/ui"
import { Popover, PopoverContent, PopoverTrigger } from "@playkit/ui"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@playkit/ui"
import { cn } from "@playkit/ui"
import { toast } from "sonner"
import { formatDbTimestamp } from "@/lib/date-utils"

interface ModelReroute {
  id: string
  source_model_name: string
  target_model_name: string
  is_active: boolean
  reason: string | null
  created_by: string
  created_at: string
  updated_at: string
}

interface ModelInfo {
  model_name: string
  model_type: string
}

export function ModelReroutesManagement() {
  const [reroutes, setReroutes] = useState<ModelReroute[]>([])
  const [loading, setLoading] = useState(true)
  const [editingReroute, setEditingReroute] = useState<ModelReroute | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [formData, setFormData] = useState({
    sourceModelName: "",
    targetModelName: "",
    reason: "",
    isActive: true
  })
  
  // Available models for Select
  const [availableModels, setAvailableModels] = useState<ModelInfo[]>([])
  const [modelsLoading, setModelsLoading] = useState(false)
  
  // Popover open states
  const [sourcePopoverOpen, setSourcePopoverOpen] = useState(false)
  const [targetPopoverOpen, setTargetPopoverOpen] = useState(false)

  // Fetch available models for Select options
  const fetchAvailableModels = useCallback(async () => {
    try {
      setModelsLoading(true)
      const response = await fetch("/api/admin/platform-models/grouped")
      if (response.ok) {
        const data = await response.json()
        const models: ModelInfo[] = data.map((m: any) => ({
          model_name: m.model_name,
          model_type: m.model_type
        }))
        setAvailableModels(models)
      }
    } catch (error) {
      console.error("Error fetching available models:", error)
    } finally {
      setModelsLoading(false)
    }
  }, [])

  const fetchReroutes = async () => {
    try {
      setLoading(true)
      const response = await fetch("/api/admin/model-reroutes?includeStats=true")
      if (response.ok) {
        const data = await response.json()
        setReroutes(data.reroutes)
      } else {
        toast.error("Failed to fetch reroutes")
      }
    } catch (error) {
      console.error("Error fetching reroutes:", error)
      toast.error("Failed to fetch reroutes")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchReroutes()
    fetchAvailableModels()
  }, [fetchAvailableModels])

  const handleCreate = async () => {
    try {
      const response = await fetch("/api/admin/model-reroutes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData)
      })

      if (response.ok) {
        toast.success("Reroute created successfully")
        setIsDialogOpen(false)
        fetchReroutes()
        resetForm()
      } else {
        const error = await response.json()
        toast.error(error.error || "Failed to create reroute")
      }
    } catch (error) {
      console.error("Error creating reroute:", error)
      toast.error("Failed to create reroute")
    }
  }

  const handleUpdate = async () => {
    if (!editingReroute) return

    try {
      const response = await fetch(`/api/admin/model-reroutes/${editingReroute.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData)
      })

      if (response.ok) {
        toast.success("Reroute updated successfully")
        setIsDialogOpen(false)
        fetchReroutes()
        setEditingReroute(null)
        resetForm()
      } else {
        const error = await response.json()
        toast.error(error.error || "Failed to update reroute")
      }
    } catch (error) {
      console.error("Error updating reroute:", error)
      toast.error("Failed to update reroute")
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this reroute?")) return

    try {
      const response = await fetch(`/api/admin/model-reroutes/${id}`, {
        method: "DELETE"
      })

      if (response.ok) {
        toast.success("Reroute deleted successfully")
        fetchReroutes()
      } else {
        toast.error("Failed to delete reroute")
      }
    } catch (error) {
      console.error("Error deleting reroute:", error)
      toast.error("Failed to delete reroute")
    }
  }

  const handleToggleStatus = async (id: string) => {
    try {
      const response = await fetch(`/api/admin/model-reroutes/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle" })
      })

      if (response.ok) {
        toast.success("Status toggled successfully")
        fetchReroutes()
      } else {
        toast.error("Failed to toggle status")
      }
    } catch (error) {
      console.error("Error toggling status:", error)
      toast.error("Failed to toggle status")
    }
  }

  const openCreateDialog = () => {
    resetForm()
    setEditingReroute(null)
    setIsDialogOpen(true)
  }

  const openEditDialog = (reroute: ModelReroute) => {
    setEditingReroute(reroute)
    setFormData({
      sourceModelName: reroute.source_model_name,
      targetModelName: reroute.target_model_name,
      reason: reroute.reason || "",
      isActive: reroute.is_active
    })
    setIsDialogOpen(true)
  }

  const resetForm = () => {
    setFormData({
      sourceModelName: "",
      targetModelName: "",
      reason: "",
      isActive: true
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">模型重路由管理</h3>
          <p className="text-sm text-gray-600">管理全局模型重路由规则</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchReroutes}>
            <RefreshCw className="w-4 h-4 mr-2" />
            刷新
          </Button>
          <Button size="sm" onClick={openCreateDialog}>
            <Plus className="w-4 h-4 mr-2" />
            创建规则
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-8 text-gray-500">加载中...</div>
      ) : reroutes.length === 0 ? (
        <Card>
          <CardContent className="text-center py-8 text-gray-500">
            暂无重路由规则
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {reroutes.map((reroute) => (
            <Card key={reroute.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="font-mono font-semibold">{reroute.source_model_name}</span>
                      <span className="text-gray-400">→</span>
                      <span className="font-mono font-semibold text-blue-600">{reroute.target_model_name}</span>
                      <Badge variant={reroute.is_active ? "default" : "secondary"}>
                        {reroute.is_active ? "激活" : "未激活"}
                      </Badge>
                    </div>
                    {reroute.reason && (
                      <p className="text-sm text-gray-600 mb-2">{reroute.reason}</p>
                    )}
                    <p className="text-xs text-gray-400">
                      创建于 {formatDbTimestamp(reroute.created_at, "zh-CN")}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleToggleStatus(reroute.id)}
                    >
                      <Power className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEditDialog(reroute)}
                    >
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDelete(reroute.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingReroute ? "编辑重路由规则" : "创建重路由规则"}</DialogTitle>
            <DialogDescription>
              配置模型重路由规则，将请求从源模型自动路由到目标模型
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>源模型名称</Label>
              <Popover open={sourcePopoverOpen} onOpenChange={setSourcePopoverOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={sourcePopoverOpen}
                    className="w-full justify-between font-normal"
                  >
                    {formData.sourceModelName || "输入或选择源模型..."}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[400px] p-0" align="start">
                  <Command>
                    <CommandInput
                      placeholder="输入模型名称或搜索..."
                      value={formData.sourceModelName}
                      onValueChange={(value) => {
                        setFormData({ ...formData, sourceModelName: value })
                      }}
                    />
                    <CommandList>
                      <CommandEmpty>
                        <div className="px-2 py-1.5 text-sm">
                          按 Enter 使用 &quot;{formData.sourceModelName}&quot;
                        </div>
                      </CommandEmpty>
                      <CommandGroup heading="已有模型（可选）">
                        {availableModels
                          .filter(m =>
                            !formData.sourceModelName ||
                            m.model_name.toLowerCase().includes(formData.sourceModelName.toLowerCase())
                          )
                          .slice(0, 10)
                          .map((model) => (
                            <CommandItem
                              key={model.model_name}
                              value={model.model_name}
                              onSelect={(value) => {
                                setFormData({ ...formData, sourceModelName: value })
                                setSourcePopoverOpen(false)
                              }}
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  formData.sourceModelName === model.model_name ? "opacity-100" : "opacity-0"
                                )}
                              />
                              <span className="font-mono">{model.model_name}</span>
                              <Badge variant="outline" className="ml-auto text-xs">
                                {model.model_type}
                              </Badge>
                            </CommandItem>
                          ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <p className="text-xs text-muted-foreground">
                可以输入任意模型名称（客户端请求的模型），或从已有模型中选择
              </p>
            </div>
            <div className="space-y-2">
              <Label>目标模型名称</Label>
              <Popover open={targetPopoverOpen} onOpenChange={setTargetPopoverOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={targetPopoverOpen}
                    className="w-full justify-between font-normal"
                  >
                    {formData.targetModelName || "选择目标模型..."}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[400px] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="搜索模型..." />
                    <CommandList>
                      <CommandEmpty>未找到模型</CommandEmpty>
                      <CommandGroup>
                        {availableModels
                          .filter(m => m.model_name !== formData.sourceModelName)
                          .map((model) => (
                            <CommandItem
                              key={model.model_name}
                              value={model.model_name}
                              onSelect={(value) => {
                                setFormData({ ...formData, targetModelName: value })
                                setTargetPopoverOpen(false)
                              }}
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  formData.targetModelName === model.model_name ? "opacity-100" : "opacity-0"
                                )}
                              />
                              <span className="font-mono">{model.model_name}</span>
                              <Badge variant="outline" className="ml-auto text-xs">
                                {model.model_type}
                              </Badge>
                            </CommandItem>
                          ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2">
              <Label htmlFor="reason">原因说明（可选）</Label>
              <Textarea
                id="reason"
                value={formData.reason}
                onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                placeholder="例如: GPT-4 服务质量下降"
                rows={3}
              />
            </div>
            <div className="flex items-center space-x-2">
              <Switch
                id="active"
                checked={formData.isActive}
                onCheckedChange={(checked) => setFormData({ ...formData, isActive: checked })}
              />
              <Label htmlFor="active">立即激活</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              取消
            </Button>
            <Button onClick={editingReroute ? handleUpdate : handleCreate}>
              {editingReroute ? "更新" : "创建"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
