"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Switch } from "@playkit/ui"
import { Tabs, TabsList, TabsTrigger } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@playkit/ui"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@playkit/ui"
import { Popover, PopoverContent, PopoverTrigger } from "@playkit/ui"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Checkbox } from "@playkit/ui"
import { cn } from "@playkit/ui"
import {
  Loader2,
  Plus,
  Search,
  MoreHorizontal,
  Pencil,
  Trash2,
  Settings2,
  Shield,
  MessageSquare,
  Image,
  Mic,
  Box,
  RefreshCw,
  Heart,
  HeartOff,
  Activity,
  Bot,
  Eye,
  EyeOff,
  RotateCcw,
  Archive,
  Check,
  ChevronsUpDown,
  ArrowRight,
} from "lucide-react"
import { toast } from "sonner"
import { ModelProvidersDialog } from "./model-providers-dialog"
import { ModelEditDialog } from "./model-edit-dialog"
import { ModelIcon } from "@/components/shared/model-icon"
import { UnifiedCreateModelDialog } from "./unified-create-model-dialog"

// Type definitions
interface ProviderInfo {
  id: string
  provider: string
  corresponding_model_name: string
  base_url: string
  weight: number
  is_active: boolean
  // Health tracking is now in Redis, fetched via /api/admin/provider-health
}

interface ModelWithProviders {
  group_id: string
  model_name: string
  model_type: "text" | "image" | "transcription" | "3d"
  description: string | null
  series: string | null
  icon: string | null
  speed: number | null
  is_recommended: boolean
  enable_failover: boolean
  max_failover_attempts: number
  failover_delay_ms: number
  is_active: boolean
  is_visible: boolean
  deleted_at: string | null
  created_at: string
  updated_at: string
  provider_count: number
  healthy_count: number
  unhealthy_count: number
  total_weight: number
  providers: ProviderInfo[]
  // Image capability fields
  supports_image_input?: boolean
  max_input_images?: number | null
  // Audio capability fields
  supports_audio_input?: boolean
  max_input_audios?: number | null
  size_validation_mode?: string | null
  size_validation_max_width?: number | null
  size_validation_max_height?: number | null
  size_validation_multiplier?: number | null
  size_validation_enum?: string[] | null
  size_aspect_ratio_map?: Record<string, string> | null
  // Model unlock/pricing fields
  requires_unlock?: boolean
  unlock_price_usd?: string | null
}

const MODEL_TYPE_CONFIG = {
  text: { icon: MessageSquare, label: "Text", color: "bg-blue-500/10 text-blue-500" },
  image: { icon: Image, label: "Image", color: "bg-purple-500/10 text-purple-500" },
  transcription: { icon: Mic, label: "Audio", color: "bg-green-500/10 text-green-500" },
  "3d": { icon: Box, label: "3D", color: "bg-orange-500/10 text-orange-500" },
}

// Weight distribution visualization
function WeightDistributionBar({
  healthyCount,
  unhealthyCount,
  templateCount,
}: {
  healthyCount: number
  unhealthyCount: number
  templateCount: number
}) {
  if (templateCount === 0) {
    return <span className="text-xs text-muted-foreground">No providers</span>
  }

  const healthyPercent = templateCount > 0 ? (healthyCount / templateCount) * 100 : 0
  const unhealthyPercent = templateCount > 0 ? (unhealthyCount / templateCount) * 100 : 0

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden flex">
        <div
          className="h-full bg-green-500 transition-all"
          style={{ width: `${healthyPercent}%` }}
        />
        <div
          className="h-full bg-red-500 transition-all"
          style={{ width: `${unhealthyPercent}%` }}
        />
      </div>
      <span className="text-xs text-muted-foreground whitespace-nowrap">
        {healthyCount}/{templateCount}
      </span>
    </div>
  )
}

// Health status badge
function HealthStatusBadge({
  healthyCount,
  unhealthyCount,
  templateCount,
}: {
  healthyCount: number
  unhealthyCount: number
  templateCount: number
}) {
  if (templateCount === 0) {
    return <Badge variant="secondary">Empty</Badge>
  }

  const healthPercent = (healthyCount / templateCount) * 100

  if (healthPercent === 100) {
    return (
      <Badge variant="default" className="bg-green-500/10 text-green-500 hover:bg-green-500/20">
        <Heart className="h-3 w-3 mr-1" />
        100%
      </Badge>
    )
  } else if (healthPercent >= 50) {
    return (
      <Badge variant="default" className="bg-yellow-500/10 text-yellow-500 hover:bg-yellow-500/20">
        <Activity className="h-3 w-3 mr-1" />
        {Math.round(healthPercent)}%
      </Badge>
    )
  } else {
    return (
      <Badge variant="destructive" className="bg-red-500/10 text-red-500 hover:bg-red-500/20">
        <HeartOff className="h-3 w-3 mr-1" />
        {Math.round(healthPercent)}%
      </Badge>
    )
  }
}

export function PlatformModelsManagement() {
  // State
  const [models, setModels] = useState<ModelWithProviders[]>([])
  const [deactivatedModels, setDeactivatedModels] = useState<ModelWithProviders[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState<string>("all")
  const [activeTab, setActiveTab] = useState<"activated" | "deactivated">("activated")

  // Dialog states
  const [providersDialogOpen, setProvidersDialogOpen] = useState(false)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [selectedModel, setSelectedModel] = useState<ModelWithProviders | null>(null)
  const [createMode, setCreateMode] = useState(false)
  const [unifiedCreateOpen, setUnifiedCreateOpen] = useState(false)

  // Deactivate dialog state
  const [deactivateDialogOpen, setDeactivateDialogOpen] = useState(false)
  const [modelToDeactivate, setModelToDeactivate] = useState<ModelWithProviders | null>(null)
  const [deactivating, setDeactivating] = useState(false)
  
  // Reroute configuration in deactivate dialog
  const [enableReroute, setEnableReroute] = useState(true)
  const [rerouteTargetModel, setRerouteTargetModel] = useState("")
  const [rerouteReason, setRerouteReason] = useState("")
  const [rerouteTargetPopoverOpen, setRerouteTargetPopoverOpen] = useState(false)

  // Fetch all models (including deactivated) and separate them
  const fetchModels = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set("includeDeleted", "true") // Include deactivated models
      if (typeFilter !== "all") params.set("modelType", typeFilter)

      const res = await fetch(`/api/admin/platform-models/grouped?${params}`)
      if (res.ok) {
        const data = await res.json()
        setModels(data.filter((m: ModelWithProviders) => !m.deleted_at))
        setDeactivatedModels(data.filter((m: ModelWithProviders) => m.deleted_at))
      } else {
        throw new Error("Failed to fetch models")
      }
    } catch (error) {
      console.error("Failed to fetch models:", error)
      toast.error("Failed to load platform models")
    } finally {
      setLoading(false)
    }
  }, [typeFilter])

  useEffect(() => {
    fetchModels()
  }, [fetchModels])

  // Filter models by search
  const currentModels = activeTab === "activated" ? models : deactivatedModels
  const filteredModels = currentModels.filter((model) =>
    model.model_name.toLowerCase().includes(search.toLowerCase()) ||
    model.description?.toLowerCase().includes(search.toLowerCase())
  )

  // Handle manage providers
  const handleManageProviders = (model: ModelWithProviders) => {
    setSelectedModel(model)
    setProvidersDialogOpen(true)
  }

  // Handle edit model
  const handleEdit = (model: ModelWithProviders) => {
    setSelectedModel(model)
    setCreateMode(false)
    setEditDialogOpen(true)
  }

  // Handle create model - use unified dialog
  const handleCreate = () => {
    setUnifiedCreateOpen(true)
  }

  // Toggle visibility (is_visible controls marketplace/list display)
  const handleToggleVisibility = async (model: ModelWithProviders) => {
    try {
      const res = await fetch(`/api/admin/model-groups/${model.group_id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isVisible: !model.is_visible }),
      })

      if (!res.ok) throw new Error("Failed to update visibility")

      toast.success(`Model ${model.is_visible ? "hidden from" : "shown in"} marketplace`)
      fetchModels()
    } catch (error) {
      console.error("Failed to toggle visibility:", error)
      toast.error("Failed to update visibility")
    }
  }

  // Reset reroute form when dialog closes
  const resetRerouteForm = () => {
    setEnableReroute(true)
    setRerouteTargetModel("")
    setRerouteReason("")
    setRerouteTargetPopoverOpen(false)
  }

  // Deactivate model (soft delete) with optional reroute
  const handleDeactivate = async () => {
    if (!modelToDeactivate) return

    setDeactivating(true)
    try {
      // Create reroute first if enabled and target is selected
      if (enableReroute && rerouteTargetModel) {
        const rerouteRes = await fetch("/api/admin/model-reroutes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceModelName: modelToDeactivate.model_name,
            targetModelName: rerouteTargetModel,
            reason: rerouteReason || `Model "${modelToDeactivate.model_name}" deactivated`,
            isActive: true
          })
        })

        if (!rerouteRes.ok) {
          const error = await rerouteRes.json()
          throw new Error(error.error || "Failed to create reroute")
        }
      }

      // Then deactivate the model
      const res = await fetch(`/api/admin/model-groups/${modelToDeactivate.group_id}`, {
        method: "DELETE",
      })

      if (!res.ok) throw new Error("Failed to deactivate model")

      const message = enableReroute && rerouteTargetModel
        ? `Model deactivated and rerouted to "${rerouteTargetModel}"`
        : "Model deactivated"
      toast.success(message)
      setDeactivateDialogOpen(false)
      setModelToDeactivate(null)
      resetRerouteForm()
      fetchModels()
    } catch (error: any) {
      console.error("Failed to deactivate model:", error)
      toast.error(error.message || "Failed to deactivate model")
    } finally {
      setDeactivating(false)
    }
  }

  // Restore model (undo soft delete)
  const handleRestore = async (model: ModelWithProviders) => {
    try {
      const res = await fetch(`/api/admin/model-groups/${model.group_id}/restore`, {
        method: "POST",
      })

      if (!res.ok) throw new Error("Failed to restore model")

      toast.success("Model restored")
      fetchModels()
    } catch (error) {
      console.error("Failed to restore model:", error)
      toast.error("Failed to restore model")
    }
  }

  // Render table for models
  const renderTable = (modelList: ModelWithProviders[], isDeactivated: boolean) => (
    <div className="border rounded-lg">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Providers</TableHead>
            <TableHead>Health</TableHead>
            <TableHead>Failover</TableHead>
            {!isDeactivated && <TableHead>Visibility</TableHead>}
            <TableHead className="w-[80px]">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow>
              <TableCell colSpan={isDeactivated ? 6 : 7} className="h-32 text-center">
                <Loader2 className="h-6 w-6 animate-spin mx-auto" />
              </TableCell>
            </TableRow>
          ) : modelList.length === 0 ? (
            <TableRow>
              <TableCell colSpan={isDeactivated ? 6 : 7} className="h-32 text-center text-muted-foreground">
                {search
                  ? "No models match your search"
                  : isDeactivated
                    ? "No deactivated models"
                    : "No platform models created yet"}
              </TableCell>
            </TableRow>
          ) : (
            modelList.map((model) => {
              const typeConfig = MODEL_TYPE_CONFIG[model.model_type]
              const TypeIcon = typeConfig.icon

              return (
                <TableRow key={model.group_id} className={isDeactivated ? "opacity-60" : ""}>
                  <TableCell>
                    <div className="flex items-start gap-3">
                      <ModelIcon
                        icon={model.icon}
                        modelName={model.model_name}
                        className="h-5 w-5 mt-0.5 flex-shrink-0"
                      />
                      <div className="space-y-1 min-w-0">
                        <div className="font-medium flex items-center gap-2 flex-wrap">
                          {model.model_name}
                          {model.is_recommended && (
                            <Badge variant="secondary" className="text-xs">★</Badge>
                          )}
                          {model.requires_unlock && (
                            <Badge variant="secondary" className="text-xs bg-amber-500/10 text-amber-600 dark:text-amber-400">
                              💰 ${model.unlock_price_usd || '?'}
                            </Badge>
                          )}
                          {isDeactivated && (
                            <Badge variant="outline" className="text-xs text-muted-foreground">
                              <Archive className="h-3 w-3 mr-1" />
                              Deactivated
                            </Badge>
                          )}
                        </div>
                        {model.description && (
                          <div className="text-xs text-muted-foreground line-clamp-1">
                            {model.description}
                          </div>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary" className={typeConfig.color}>
                      <TypeIcon className="h-3 w-3 mr-1" />
                      {typeConfig.label}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      <Badge variant="outline">{model.provider_count} providers</Badge>
                      <WeightDistributionBar
                        healthyCount={model.healthy_count}
                        unhealthyCount={model.unhealthy_count}
                        templateCount={model.provider_count}
                      />
                    </div>
                  </TableCell>
                  <TableCell>
                    <HealthStatusBadge
                      healthyCount={model.healthy_count}
                      unhealthyCount={model.unhealthy_count}
                      templateCount={model.provider_count}
                    />
                  </TableCell>
                  <TableCell>
                    {model.enable_failover ? (
                      <div className="flex items-center gap-1.5">
                        <Shield className="h-4 w-4 text-green-500" />
                        <span className="text-xs text-muted-foreground">
                          {model.max_failover_attempts}x
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">Disabled</span>
                    )}
                  </TableCell>
                  {!isDeactivated && (
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2"
                        onClick={() => handleToggleVisibility(model)}
                      >
                        {model.is_visible !== false ? (
                          <Eye className="h-4 w-4 text-green-500" />
                        ) : (
                          <EyeOff className="h-4 w-4 text-muted-foreground" />
                        )}
                      </Button>
                    </TableCell>
                  )}
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {isDeactivated ? (
                          <DropdownMenuItem onClick={() => handleRestore(model)}>
                            <RotateCcw className="h-4 w-4 mr-2" />
                            Restore
                          </DropdownMenuItem>
                        ) : (
                          <>
                            <DropdownMenuItem onClick={() => handleManageProviders(model)}>
                              <Settings2 className="h-4 w-4 mr-2" />
                              Manage Providers
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleEdit(model)}>
                              <Pencil className="h-4 w-4 mr-2" />
                              Edit Model
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => {
                                setModelToDeactivate(model)
                                setDeactivateDialogOpen(true)
                              }}
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Deactivate
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              )
            })
          )}
        </TableBody>
      </Table>
    </div>
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Bot className="h-6 w-6" />
            Platform Models
          </h2>
          <p className="text-muted-foreground">
            Manage AI models and their provider configurations
          </p>
        </div>
        <Button onClick={handleCreate}>
          <Plus className="h-4 w-4 mr-2" />
          Create Model
        </Button>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "activated" | "deactivated")}>
        <div className="flex items-center justify-between">
          <TabsList>
            <TabsTrigger value="activated" className="gap-2">
              <Bot className="h-4 w-4" />
              Activated Models
              <Badge variant="secondary" className="ml-1">{models.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="deactivated" className="gap-2">
              <Archive className="h-4 w-4" />
              Deactivated
              {deactivatedModels.length > 0 && (
                <Badge variant="secondary" className="ml-1">{deactivatedModels.length}</Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <Button variant="outline" size="icon" onClick={() => fetchModels()}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </Tabs>

      {/* Filters */}
      <div className="flex items-center gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search models..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-[150px]">
            <SelectValue placeholder="Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="text">Text</SelectItem>
            <SelectItem value="image">Image</SelectItem>
            <SelectItem value="transcription">Transcription</SelectItem>
            <SelectItem value="3d">3D</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      {renderTable(filteredModels, activeTab === "deactivated")}

      {/* Providers Dialog */}
      {selectedModel && (
        <ModelProvidersDialog
          open={providersDialogOpen}
          onOpenChange={setProvidersDialogOpen}
          groupId={selectedModel.group_id}
          modelName={selectedModel.model_name}
          modelType={selectedModel.model_type}
          onRefresh={fetchModels}
        />
      )}

      {/* Edit/Create Dialog */}
      <ModelEditDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        model={selectedModel}
        mode={createMode ? "create" : "edit"}
        onSuccess={fetchModels}
      />

      {/* Unified Create Model Dialog */}
      <UnifiedCreateModelDialog
        open={unifiedCreateOpen}
        onOpenChange={setUnifiedCreateOpen}
        onSuccess={fetchModels}
      />

      {/* Deactivate Confirmation Dialog with Reroute Option */}
      <Dialog 
        open={deactivateDialogOpen} 
        onOpenChange={(open) => {
          setDeactivateDialogOpen(open)
          if (!open) {
            resetRerouteForm()
          }
        }}
      >
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>停用模型</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-3">
                <p>确定要停用 "<strong>{modelToDeactivate?.model_name}</strong>" 吗？</p>
                <div className="text-sm">
                  <strong>停用后：</strong>
                  <ul className="list-disc list-inside mt-1 space-y-1 text-muted-foreground">
                    <li>模型将从路由中移除（API请求将失败）</li>
                    <li>从市场和模型列表中隐藏</li>
                    <li>移至"已停用"标签页</li>
                  </ul>
                </div>
              </div>
            </DialogDescription>
          </DialogHeader>

          {/* Reroute Configuration */}
          <div className="space-y-4 py-4 border-t border-b">
            <div className="flex items-start space-x-3">
              <Checkbox
                id="enable-reroute"
                checked={enableReroute}
                onCheckedChange={(checked) => setEnableReroute(checked === true)}
              />
              <div className="space-y-1">
                <Label 
                  htmlFor="enable-reroute" 
                  className="font-medium cursor-pointer"
                >
                  同时设置重路由（推荐）
                </Label>
                <p className="text-xs text-muted-foreground">
                  将对此模型的请求自动重定向到其他模型，避免API调用失败
                </p>
              </div>
            </div>

            {enableReroute && (
              <div className="ml-6 space-y-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span className="font-mono">{modelToDeactivate?.model_name}</span>
                  <ArrowRight className="h-4 w-4" />
                  <span className="text-foreground font-medium">
                    {rerouteTargetModel || "选择目标模型"}
                  </span>
                </div>

                <div className="space-y-2">
                  <Label>目标模型</Label>
                  <Popover open={rerouteTargetPopoverOpen} onOpenChange={setRerouteTargetPopoverOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={rerouteTargetPopoverOpen}
                        className="w-full justify-between font-normal"
                      >
                        {rerouteTargetModel || "选择目标模型..."}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[400px] p-0" align="start">
                      <Command>
                        <CommandInput placeholder="搜索模型..." />
                        <CommandList>
                          <CommandEmpty>未找到模型</CommandEmpty>
                          <CommandGroup>
                            {models
                              .filter(m => m.model_name !== modelToDeactivate?.model_name)
                              .map((model) => {
                                const typeConfig = MODEL_TYPE_CONFIG[model.model_type]
                                return (
                                  <CommandItem
                                    key={model.model_name}
                                    value={model.model_name}
                                    onSelect={(value) => {
                                      setRerouteTargetModel(value)
                                      setRerouteTargetPopoverOpen(false)
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        "mr-2 h-4 w-4",
                                        rerouteTargetModel === model.model_name ? "opacity-100" : "opacity-0"
                                      )}
                                    />
                                    <span className="font-mono flex-1">{model.model_name}</span>
                                    <Badge variant="outline" className={cn("ml-2 text-xs", typeConfig.color)}>
                                      {typeConfig.label}
                                    </Badge>
                                  </CommandItem>
                                )
                              })}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reroute-reason">原因说明（可选）</Label>
                  <Input
                    id="reroute-reason"
                    value={rerouteReason}
                    onChange={(e) => setRerouteReason(e.target.value)}
                    placeholder="例如：模型服务质量下降"
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button 
              variant="outline" 
              onClick={() => {
                setDeactivateDialogOpen(false)
                resetRerouteForm()
              }}
              disabled={deactivating}
            >
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeactivate}
              disabled={deactivating || (enableReroute && !rerouteTargetModel)}
            >
              {deactivating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  处理中...
                </>
              ) : (
                "停用模型"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
