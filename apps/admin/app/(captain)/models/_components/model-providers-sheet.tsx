"use client"

import * as React from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
  Slider,
  Switch,
} from "@playkit/ui"
import {
  AlertTriangle,
  ChevronDown,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Zap,
} from "lucide-react"
import { toast } from "sonner"
import type {
  KeyMeta,
  ModelGroupRow,
  ProviderHealthInfo,
  ProviderInfoRow,
  ProviderMeta,
  TemplateRow,
} from "../_types"
import {
  assignTemplateToGroupAction,
  removeTemplateFromGroupAction,
  toggleTemplateAction,
  updateTemplateWeightAction,
} from "../_actions"
import { ProviderHealthIndicator } from "./health-indicators"
import { TemplateSheet } from "./template-sheet"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  group: ModelGroupRow
  allTemplates: TemplateRow[]
  providers: ProviderMeta[]
  keys: KeyMeta[]
  onEditTemplate?: (template: TemplateRow) => void
}

export function ModelProvidersSheet({
  open,
  onOpenChange,
  group,
  allTemplates,
  providers: providerMetas,
  keys,
  onEditTemplate,
}: Props) {
  const [healthMap, setHealthMap] = React.useState<Record<string, ProviderHealthInfo>>({})
  const [loadingHealth, setLoadingHealth] = React.useState(false)

  // Inline "create new template" flow.
  const [createOpen, setCreateOpen] = React.useState(false)
  const [createPresetGroupId, setCreatePresetGroupId] = React.useState<string | undefined>(undefined)

  const standaloneTemplates = allTemplates.filter((t) => t.groupId == null)
  const totalWeight = group.providers.reduce(
    (sum, p) => sum + (p.isActive ? p.weight : 0),
    0,
  )

  const fetchHealth = React.useCallback(async () => {
    setLoadingHealth(true)
    try {
      const res = await fetch(`/api/admin/provider-health?groupId=${group.groupId}`)
      if (res.ok) {
        const data = await res.json()
        const map: Record<string, ProviderHealthInfo> = {}
        for (const p of data.providers ?? []) {
          map[p.templateId] = p
        }
        setHealthMap(map)
      }
    } catch {
      // health is optional
    }
    setLoadingHealth(false)
  }, [group.groupId])

  React.useEffect(() => {
    if (open) fetchHealth()
  }, [open, fetchHealth])

  const handleSimulate = async (templateId: string, mode: string | "stop") => {
    try {
      if (mode === "stop") {
        await fetch(`/api/admin/simulation/${templateId}`, { method: "DELETE" })
        toast.success("已停止模拟")
      } else {
        await fetch(`/api/admin/simulation/${templateId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode }),
        })
        toast.success("模拟故障已启动")
      }
      setTimeout(fetchHealth, 1000)
    } catch {
      toast.error("操作失败")
    }
  }

  const handleResetHealth = async (templateId: string) => {
    try {
      await fetch(`/api/admin/provider-health/${templateId}`, { method: "DELETE" })
      toast.success("健康状态已重置")
      fetchHealth()
    } catch {
      toast.error("重置失败")
    }
  }

  const handleResetAllHealth = async () => {
    for (const p of group.providers) {
      await fetch(`/api/admin/provider-health/${p.id}`, { method: "DELETE" })
    }
    toast.success("全组健康状态已重置")
    fetchHealth()
  }

  const handleWeightChange = async (templateId: string, weight: number) => {
    const r = await updateTemplateWeightAction({ templateId, weight })
    if (!r.ok) toast.error("权重更新失败")
  }

  const handleToggleActive = async (templateId: string, isActive: boolean) => {
    const r = await toggleTemplateAction({ templateId, isActive })
    if (!r.ok) toast.error("状态更新失败")
  }

  const handleRemoveFromGroup = async (p: ProviderInfoRow) => {
    if (!confirm(`确定将「${p.correspondingModelName}」从组中移除？模板将被删除（模板必须归属于模型组）。`)) return
    const r = await removeTemplateFromGroupAction({ templateId: p.id })
    if (r.ok) toast.success("已从组中移除")
    else toast.error(r.message ?? "操作失败")
  }

  const handleLinkExisting = async (templateId: string) => {
    const r = await assignTemplateToGroupAction({
      templateId,
      groupId: group.groupId,
      weight: 100,
    })
    if (r.ok) toast.success("已关联到组")
    else toast.error(r.message ?? "关联失败")
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="flex w-[min(840px,90vw)] flex-col gap-0 p-0 sm:max-w-none"
        >
          <SheetHeader className="shrink-0 space-y-0.5 border-b px-5 py-3">
            <SheetTitle>管理 Providers — {group.modelName}</SheetTitle>
          </SheetHeader>
          <SheetBody className="space-y-4 px-5 py-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                {group.providers.length} 个 Provider
                {loadingHealth && "  加载健康数据中…"}
              </span>
              <Button variant="ghost" size="sm" onClick={handleResetAllHealth}>
                <RefreshCw className="mr-1 h-3.5 w-3.5" />
                重置全部健康
              </Button>
            </div>

            {group.providers.length === 0 ? (
              <div className="flex h-20 items-center justify-center text-sm text-muted-foreground">
                暂无 Provider，请添加
              </div>
            ) : (
              group.providers.map((p) => {
                const health = healthMap[p.id]
                const pct =
                  totalWeight > 0 && p.isActive ? Math.round((p.weight / totalWeight) * 100) : 0
                const drift = p.driftCount ?? 0
                return (
                  <Card key={p.id}>
                    <CardContent className="space-y-3 p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <Badge variant="outline">{p.provider}</Badge>
                            <span className="font-medium text-sm">{p.correspondingModelName}</span>
                            {drift > 0 && (
                              <Badge
                                variant="outline"
                                className="gap-1 border-amber-400 text-amber-900 dark:text-amber-200"
                              >
                                <AlertTriangle className="h-3 w-3" />
                                {drift} 处漂移
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">{p.baseUrl}</p>
                        </div>
                        <Switch
                          checked={p.isActive}
                          onCheckedChange={(v) => handleToggleActive(p.id, v)}
                        />
                      </div>

                      {health && (
                        <ProviderHealthIndicator
                          isHealthy={health.isHealthy}
                          failures={health.failures}
                          latency={health.latency}
                        />
                      )}

                      <div className="flex items-center gap-3">
                        <Label className="w-12 shrink-0 text-xs">权重</Label>
                        <Slider
                          value={[p.weight]}
                          min={0}
                          max={1000}
                          step={10}
                          onValueCommit={([v]) => handleWeightChange(p.id, v)}
                          className="flex-1"
                        />
                        <span className="w-20 text-right text-xs text-muted-foreground">
                          {p.weight} ({pct}%)
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm">
                              <Zap className="mr-1 h-3.5 w-3.5" />
                              模拟故障
                              <ChevronDown className="ml-1 h-3 w-3" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent>
                            <DropdownMenuItem onClick={() => handleSimulate(p.id, "once")}>
                              模拟一次
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleSimulate(p.id, "5min")}>
                              模拟 5 分钟
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleSimulate(p.id, "10min")}>
                              模拟 10 分钟
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleSimulate(p.id, "60min")}>
                              模拟 60 分钟
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleSimulate(p.id, "stop")}>
                              停止模拟
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>

                        <Button variant="outline" size="sm" onClick={() => handleResetHealth(p.id)}>
                          <RefreshCw className="mr-1 h-3.5 w-3.5" />
                          重置
                        </Button>

                        {onEditTemplate && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              const full = allTemplates.find((t) => t.id === p.id)
                              if (full) onEditTemplate(full)
                            }}
                          >
                            <Pencil className="mr-1 h-3.5 w-3.5" />
                            编辑
                          </Button>
                        )}

                        <Button
                          variant="ghost"
                          size="sm"
                          className="ml-auto text-destructive"
                          onClick={() => handleRemoveFromGroup(p)}
                        >
                          <Minus className="mr-1 h-3.5 w-3.5" />
                          从组中移除
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )
              })
            )}

            <Separator />

            <div className="space-y-3">
              <h4 className="text-sm font-medium">添加 Provider</h4>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setCreatePresetGroupId(group.groupId)
                    setCreateOpen(true)
                  }}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  创建新 Provider 模板
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setCreatePresetGroupId(undefined)
                    setCreateOpen(true)
                  }}
                >
                  创建独立模板
                </Button>
              </div>
              {standaloneTemplates.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">或从已有独立模板关联：</p>
                  <Select onValueChange={(templateId) => handleLinkExisting(templateId)}>
                    <SelectTrigger className="h-8">
                      <SelectValue placeholder="选择已有独立模板…" />
                    </SelectTrigger>
                    <SelectContent>
                      {standaloneTemplates.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.modelName} ({t.provider}) → {t.correspondingModelName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {standaloneTemplates.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  无可用的独立模板。使用上方按钮创建一个新模板。
                </p>
              )}
            </div>
          </SheetBody>
        </SheetContent>
      </Sheet>

      {createOpen && (
        <TemplateSheet
          open={createOpen}
          onOpenChange={setCreateOpen}
          mode="create"
          providers={providerMetas}
          groups={[group]}
          keys={keys}
          presetGroupId={createPresetGroupId}
        />
      )}
    </>
  )
}
