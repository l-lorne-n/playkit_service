"use client"

import { useState, useEffect } from "react"
import { Button } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Slider } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { Loader2, Trash2, Plus, AlertTriangle, Heart, HeartOff, Activity, RefreshCw } from "lucide-react"
import { toast } from "sonner"

// Health info from Redis
interface ProviderHealthInfo {
  templateId: string
  failures: number
  lastFailure: number | null
  latency: number | null
  isHealthy: boolean
}

export interface GroupTemplateInfo {
  id: string
  model_name: string
  corresponding_model_name: string
  provider: string
  base_url: string
  weight: number
  is_active: boolean
  // Health tracking is now in Redis, fetched via /api/admin/provider-health
}

interface AvailableTemplate {
  id: string
  model_name: string
  provider: string
  corresponding_model_name: string
}

interface ModelGroupTemplatesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupId: string
  groupName: string
  modelType: string
  templates: GroupTemplateInfo[]
  onRefresh: () => void
}

// Health status indicator component - calculates status from failure count
function HealthIndicator({
  failures = 0,
  threshold = 5,
}: {
  failures?: number
  threshold?: number
}) {
  // Determine status based on real-time failure count
  // Use configurable threshold from circuit breaker config
  const degradedThreshold = Math.ceil(threshold * 0.6) // ~60% of threshold = degraded
  const status: "healthy" | "degraded" | "unhealthy" =
    failures >= threshold ? "unhealthy" : failures >= degradedThreshold ? "degraded" : "healthy"

  const config = {
    healthy: { icon: Heart, color: "text-green-500", bg: "bg-green-500/10", label: "Healthy" },
    degraded: { icon: Activity, color: "text-yellow-500", bg: "bg-yellow-500/10", label: "Degraded" },
    unhealthy: { icon: HeartOff, color: "text-red-500", bg: "bg-red-500/10", label: "Unhealthy" },
  }

  const { icon: Icon, color, bg, label } = config[status]

  return (
    <div className={`flex items-center gap-1.5 px-2 py-1 rounded-full ${bg}`}>
      <Icon className={`h-3.5 w-3.5 ${color}`} />
      <span className={`text-xs font-medium ${color}`}>
        {label}{failures > 0 ? ` (${failures}/${threshold})` : ""}
      </span>
    </div>
  )
}

// Weight distribution bar component
function WeightBar({ weight, totalWeight }: { weight: number; totalWeight: number }) {
  const percentage = totalWeight > 0 ? (weight / totalWeight) * 100 : 0
  return (
    <div className="flex items-center gap-2 w-full">
      <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
        <div
          className="h-full bg-primary transition-all duration-300"
          style={{ width: `${percentage}%` }}
        />
      </div>
      <span className="text-xs text-muted-foreground min-w-[3ch] text-right">
        {Math.round(percentage)}%
      </span>
    </div>
  )
}

export function ModelGroupTemplatesDialog({
  open,
  onOpenChange,
  groupId,
  groupName,
  modelType,
  templates: initialTemplates,
  onRefresh,
}: ModelGroupTemplatesDialogProps) {
  const [templates, setTemplates] = useState<GroupTemplateInfo[]>(initialTemplates)
  const [pendingChanges, setPendingChanges] = useState<Map<string, number>>(new Map())
  const [availableTemplates, setAvailableTemplates] = useState<AvailableTemplate[]>([])
  const [loadingAvailable, setLoadingAvailable] = useState(false)
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("")
  const [newTemplateWeight, setNewTemplateWeight] = useState(100)
  const [submitting, setSubmitting] = useState(false)
  const [removeDialogOpen, setRemoveDialogOpen] = useState(false)
  const [templateToRemove, setTemplateToRemove] = useState<string | null>(null)
  const [healthInfos, setHealthInfos] = useState<Map<string, ProviderHealthInfo>>(new Map())
  const [failureThreshold, setFailureThreshold] = useState(5) // From circuit breaker config

  // Fetch health info from Redis
  const fetchHealthInfo = async () => {
    try {
      const res = await fetch(`/api/admin/provider-health?groupId=${groupId}`)
      if (res.ok) {
        const data = await res.json()
        const healthMap = new Map<string, ProviderHealthInfo>()
        for (const info of data.providers || []) {
          healthMap.set(info.templateId, info)
        }
        setHealthInfos(healthMap)
        // Update failure threshold from circuit breaker config
        if (typeof data.failureThreshold === "number") {
          setFailureThreshold(data.failureThreshold)
        }
      }
    } catch (error) {
      console.error("Failed to fetch health info:", error)
    }
  }

  // Update templates when initial data changes
  useEffect(() => {
    setTemplates(initialTemplates)
    setPendingChanges(new Map())
  }, [initialTemplates])

  // Fetch available templates and health info
  useEffect(() => {
    if (open) {
      fetchAvailableTemplates()
      fetchHealthInfo()
    }
  }, [open, modelType, groupId])

  const fetchAvailableTemplates = async () => {
    setLoadingAvailable(true)
    try {
      const res = await fetch(`/api/admin/model-groups?availableTemplates=true&modelType=${modelType}`)
      if (res.ok) {
        const data = await res.json()
        setAvailableTemplates(data)
      }
    } catch (error) {
      console.error("Failed to fetch available templates:", error)
    } finally {
      setLoadingAvailable(false)
    }
  }

  // Calculate total weight
  const totalWeight = templates.reduce((sum, t) => {
    const pending = pendingChanges.get(t.id)
    return sum + (pending !== undefined ? pending : t.weight)
  }, 0)

  // Handle weight change
  const handleWeightChange = (templateId: string, weight: number) => {
    setPendingChanges(prev => new Map(prev).set(templateId, weight))
  }

  // Get current weight for template
  const getWeight = (template: GroupTemplateInfo) => {
    return pendingChanges.get(template.id) ?? template.weight
  }

  // Save weight changes
  const handleSaveChanges = async () => {
    if (pendingChanges.size === 0) return

    setSubmitting(true)
    try {
      const updates = Array.from(pendingChanges.entries())

      for (const [templateId, weight] of updates) {
        const res = await fetch(`/api/admin/model-groups/${groupId}/templates/${templateId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ weight }),
        })

        if (!res.ok) {
          const error = await res.json()
          throw new Error(error.error || "Failed to update weight")
        }
      }

      toast.success(`Updated ${updates.length} template(s)`)
      setPendingChanges(new Map())
      onRefresh()
    } catch (error) {
      console.error("Failed to save changes:", error)
      toast.error(error instanceof Error ? error.message : "Failed to save changes")
    } finally {
      setSubmitting(false)
    }
  }

  // Add template to group
  const handleAddTemplate = async () => {
    if (!selectedTemplateId) return

    setSubmitting(true)
    try {
      const res = await fetch(`/api/admin/model-groups/${groupId}/templates/${selectedTemplateId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weight: newTemplateWeight }),
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || "Failed to add template")
      }

      toast.success("Template added to group")
      setSelectedTemplateId("")
      setNewTemplateWeight(100)
      onRefresh()
      fetchAvailableTemplates()
    } catch (error) {
      console.error("Failed to add template:", error)
      toast.error(error instanceof Error ? error.message : "Failed to add template")
    } finally {
      setSubmitting(false)
    }
  }

  // Remove template from group
  const handleRemoveTemplate = async () => {
    if (!templateToRemove) return

    setSubmitting(true)
    try {
      const res = await fetch(`/api/admin/model-groups/${groupId}/templates/${templateToRemove}`, {
        method: "DELETE",
      })

      if (!res.ok) {
        const error = await res.json()
        throw new Error(error.error || "Failed to remove template")
      }

      toast.success("Template removed from group")
      setTemplateToRemove(null)
      setRemoveDialogOpen(false)
      onRefresh()
      fetchAvailableTemplates()
    } catch (error) {
      console.error("Failed to remove template:", error)
      toast.error(error instanceof Error ? error.message : "Failed to remove template")
    } finally {
      setSubmitting(false)
    }
  }

  const hasPendingChanges = pendingChanges.size > 0

  return (
    <>
      <Dialog open={open} onOpenChange={(isOpen) => {
        if (!isOpen && hasPendingChanges) {
          // Discard changes confirmation could go here
        }
        onOpenChange(isOpen)
      }}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Manage Providers for "{groupName}"</DialogTitle>
            <DialogDescription>
              Configure provider weights and manage template associations
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            {/* Associated Templates */}
            <div className="space-y-3">
              <Label className="text-base">Associated Providers ({templates.length})</Label>

              {templates.length === 0 ? (
                <div className="p-4 text-center text-muted-foreground border rounded-lg border-dashed">
                  No providers associated. Add a provider template below.
                </div>
              ) : (
                <div className="space-y-3">
                  {templates.map((template) => (
                    <div
                      key={template.id}
                      className="p-4 border rounded-lg space-y-3 hover:bg-muted/50 transition-colors"
                    >
                      {/* Header Row */}
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <HealthIndicator
                              failures={healthInfos.get(template.id)?.failures ?? 0}
                              threshold={failureThreshold}
                            />
                            <span className="font-medium truncate">{template.provider}</span>
                            {!template.is_active && (
                              <Badge variant="secondary" className="text-xs">Inactive</Badge>
                            )}
                          </div>
                          <div className="text-sm text-muted-foreground mt-1 truncate">
                            {template.corresponding_model_name} | {template.base_url}
                          </div>
                          {healthInfos.get(template.id)?.latency && (
                            <div className="text-xs text-muted-foreground mt-1">
                              Avg latency: {Math.round(healthInfos.get(template.id)!.latency!)}ms
                            </div>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => {
                            setTemplateToRemove(template.id)
                            setRemoveDialogOpen(true)
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>

                      {/* Weight Slider */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-sm">Weight</Label>
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              value={getWeight(template)}
                              onChange={(e) => {
                                const val = Math.max(0, Math.min(100, parseInt(e.target.value) || 0))
                                handleWeightChange(template.id, val)
                              }}
                              className="w-16 h-7 text-center text-sm"
                              min={0}
                              max={100}
                            />
                          </div>
                        </div>
                        <Slider
                          value={[getWeight(template)]}
                          onValueChange={([value]) => handleWeightChange(template.id, value)}
                          min={0}
                          max={100}
                          step={5}
                          className="w-full"
                        />
                        <WeightBar weight={getWeight(template)} totalWeight={totalWeight} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Add Template Section */}
            <div className="p-4 border rounded-lg border-dashed space-y-3">
              <Label className="text-sm flex items-center gap-2">
                <Plus className="h-4 w-4" />
                Add Provider
              </Label>
              <div className="flex gap-3">
                <Select
                  value={selectedTemplateId}
                  onValueChange={setSelectedTemplateId}
                  disabled={loadingAvailable}
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder={loadingAvailable ? "Loading..." : "Select a template..."} />
                  </SelectTrigger>
                  <SelectContent>
                    {availableTemplates.length === 0 ? (
                      <div className="p-2 text-sm text-muted-foreground text-center">
                        No available templates
                      </div>
                    ) : (
                      availableTemplates.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          <div className="flex flex-col">
                            <span>{t.model_name}</span>
                            <span className="text-xs text-muted-foreground">
                              {t.provider} - {t.corresponding_model_name}
                            </span>
                          </div>
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  value={newTemplateWeight}
                  onChange={(e) => setNewTemplateWeight(Math.max(0, Math.min(100, parseInt(e.target.value) || 0)))}
                  className="w-20"
                  placeholder="Weight"
                  min={0}
                  max={100}
                />
                <Button
                  onClick={handleAddTemplate}
                  disabled={!selectedTemplateId || submitting}
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
                </Button>
              </div>
            </div>

            {/* Info Box */}
            <div className="flex items-start gap-2 p-3 bg-muted/50 rounded-lg text-sm text-muted-foreground">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>
                Templates with weight 0 are only used during failover. Weights determine traffic distribution among healthy providers.
              </span>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveChanges}
              disabled={!hasPendingChanges || submitting}
            >
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {hasPendingChanges ? `Save Changes (${pendingChanges.size})` : "No Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={removeDialogOpen} onOpenChange={setRemoveDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Provider?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this provider configuration. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleRemoveTemplate} disabled={submitting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
