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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@playkit/ui"
import { Loader2, Trash2, Plus, AlertTriangle, Heart, HeartOff, Activity, Link, FlaskConical, X, RefreshCw, Pencil } from "lucide-react"
import { toast } from "sonner"
import { getResponseErrorMessage } from "@/lib/api-error-utils"
import { ProviderCreateDialog, type ProviderData } from "./provider-create-dialog"

// Simulation types
type SimulationMode = "once" | "5min" | "10min" | "60min"

interface SimulationConfig {
  templateId: string
  mode: SimulationMode
  createdAt: number
  expiresAt: number | null
  remainingCount: number | null
}

// Health info from API
interface ProviderHealthInfo {
  templateId: string
  failures: number
  lastFailure: number | null
  latency: number | null
  isHealthy: boolean
}

export interface ProviderInfo {
  id: string
  provider: string
  corresponding_model_name: string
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

interface ModelProvidersDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupId: string
  modelName: string
  modelType: "text" | "image" | "transcription" | "3d"
  onRefresh: () => void
}

// Health status indicator component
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

export function ModelProvidersDialog({
  open,
  onOpenChange,
  groupId,
  modelName,
  modelType,
  onRefresh,
}: ModelProvidersDialogProps) {
  const [providers, setProviders] = useState<ProviderInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [pendingChanges, setPendingChanges] = useState<Map<string, number>>(new Map())
  const [availableTemplates, setAvailableTemplates] = useState<AvailableTemplate[]>([])
  const [loadingAvailable, setLoadingAvailable] = useState(false)
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("")
  const [newTemplateWeight, setNewTemplateWeight] = useState(100)
  const [submitting, setSubmitting] = useState(false)
  const [removeDialogOpen, setRemoveDialogOpen] = useState(false)
  const [templateToRemove, setTemplateToRemove] = useState<string | null>(null)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [providerToEdit, setProviderToEdit] = useState<ProviderData | null>(null)
  const [loadingProviderId, setLoadingProviderId] = useState<string | null>(null)
  const [simulations, setSimulations] = useState<Map<string, SimulationConfig>>(new Map())
  const [simulatingId, setSimulatingId] = useState<string | null>(null)
  const [healthInfos, setHealthInfos] = useState<Map<string, ProviderHealthInfo>>(new Map())
  const [resettingHealthId, setResettingHealthId] = useState<string | null>(null)
  const [failureThreshold, setFailureThreshold] = useState(5) // From circuit breaker config

  // Fetch simulations for all providers
  const fetchSimulations = async () => {
    try {
      const res = await fetch("/api/admin/simulation")
      if (res.ok) {
        const data = await res.json()
        const simMap = new Map<string, SimulationConfig>()
        for (const sim of data.simulations || []) {
          simMap.set(sim.templateId, sim)
        }
        setSimulations(simMap)
      }
    } catch (error) {
      console.error("Failed to fetch simulations:", error)
    }
  }

  // Fetch health info for all providers in the group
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

  // Reset health for a specific provider
  const resetProviderHealth = async (templateId: string) => {
    setResettingHealthId(templateId)
    try {
      const res = await fetch(`/api/admin/provider-health/${templateId}`, {
        method: "DELETE",
      })

      if (!res.ok) {
        throw new Error(await getResponseErrorMessage(res, "Failed to reset health"))
      }

      // Refresh health info
      await fetchHealthInfo()
      toast.success("Provider health reset")
    } catch (error) {
      console.error("Failed to reset provider health:", error)
      toast.error(error instanceof Error ? error.message : "Failed to reset health")
    } finally {
      setResettingHealthId(null)
    }
  }

  // Reset health for all providers in the group
  const resetAllHealth = async () => {
    setResettingHealthId("all")
    try {
      const res = await fetch(`/api/admin/provider-health?groupId=${groupId}`, {
        method: "DELETE",
      })

      if (!res.ok) {
        throw new Error(await getResponseErrorMessage(res, "Failed to reset health"))
      }

      await fetchHealthInfo()
      toast.success("All provider health reset")
    } catch (error) {
      console.error("Failed to reset all health:", error)
      toast.error(error instanceof Error ? error.message : "Failed to reset health")
    } finally {
      setResettingHealthId(null)
    }
  }

  // Enable simulation for a provider
  const enableSimulation = async (templateId: string, mode: SimulationMode) => {
    setSimulatingId(templateId)
    try {
      const res = await fetch("/api/admin/simulation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId, mode }),
      })

      if (!res.ok) {
        throw new Error(await getResponseErrorMessage(res, "Failed to enable simulation"))
      }

      const data = await res.json()
      setSimulations(prev => new Map(prev).set(templateId, data.simulation))

      const modeLabels: Record<SimulationMode, string> = {
        once: "1 time",
        "5min": "5 minutes",
        "10min": "10 minutes",
        "60min": "60 minutes",
      }
      toast.success(`Simulation enabled: ${modeLabels[mode]}`)
    } catch (error) {
      console.error("Failed to enable simulation:", error)
      toast.error(error instanceof Error ? error.message : "Failed to enable simulation")
    } finally {
      setSimulatingId(null)
    }
  }

  // Disable simulation for a provider
  const disableSimulation = async (templateId: string) => {
    setSimulatingId(templateId)
    try {
      const res = await fetch(`/api/admin/simulation/${templateId}`, {
        method: "DELETE",
      })

      if (!res.ok) {
        throw new Error(await getResponseErrorMessage(res, "Failed to disable simulation"))
      }

      setSimulations(prev => {
        const next = new Map(prev)
        next.delete(templateId)
        return next
      })

      toast.success("Simulation disabled")
    } catch (error) {
      console.error("Failed to disable simulation:", error)
      toast.error(error instanceof Error ? error.message : "Failed to disable simulation")
    } finally {
      setSimulatingId(null)
    }
  }

  // Fetch providers for this group
  const fetchProviders = async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/model-groups/${groupId}/templates`)
      if (res.ok) {
        const data = await res.json()
        setProviders(data)
      }
    } catch (error) {
      console.error("Failed to fetch providers:", error)
      toast.error("Failed to load providers")
    } finally {
      setLoading(false)
    }
  }

  // Fetch available templates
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

  // Fetch data when dialog opens
  useEffect(() => {
    if (open) {
      fetchProviders()
      fetchAvailableTemplates()
      fetchSimulations()
      fetchHealthInfo()
      setPendingChanges(new Map())
    }
  }, [open, groupId, modelType])

  // Calculate total weight for actual percentage display
  const totalWeight = providers.reduce((sum, p) => {
    const pending = pendingChanges.get(p.id)
    return sum + (pending !== undefined ? pending : p.weight)
  }, 0)

  // Calculate actual percentage for a provider
  const getActualPercentage = (weight: number) => {
    if (totalWeight === 0) return 0
    return Math.round((weight / totalWeight) * 100)
  }

  // Handle weight change
  const handleWeightChange = (providerId: string, weight: number) => {
    setPendingChanges(prev => new Map(prev).set(providerId, weight))
  }

  // Get current weight for provider
  const getWeight = (provider: ProviderInfo) => {
    return pendingChanges.get(provider.id) ?? provider.weight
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
          throw new Error(await getResponseErrorMessage(res, "Failed to update weight"))
        }
      }

      toast.success(`Updated ${updates.length} provider(s)`)
      setPendingChanges(new Map())
      fetchProviders()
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
        throw new Error(await getResponseErrorMessage(res, "Failed to add provider"))
      }

      toast.success("Provider added")
      setSelectedTemplateId("")
      setNewTemplateWeight(100)
      fetchProviders()
      fetchAvailableTemplates()
      onRefresh()
    } catch (error) {
      console.error("Failed to add provider:", error)
      toast.error(error instanceof Error ? error.message : "Failed to add provider")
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
        throw new Error(await getResponseErrorMessage(res, "Failed to remove provider"))
      }

      toast.success("Provider removed")
      setTemplateToRemove(null)
      setRemoveDialogOpen(false)
      fetchProviders()
      fetchAvailableTemplates()
      onRefresh()
    } catch (error) {
      console.error("Failed to remove provider:", error)
      toast.error(error instanceof Error ? error.message : "Failed to remove provider")
    } finally {
      setSubmitting(false)
    }
  }

  const hasPendingChanges = pendingChanges.size > 0

  // Handle create dialog success
  const handleCreateSuccess = () => {
    fetchProviders()
    fetchAvailableTemplates()
    onRefresh()
  }

  // Handle edit dialog success
  const handleEditSuccess = () => {
    fetchProviders()
    fetchAvailableTemplates()
    onRefresh()
    setProviderToEdit(null)
  }

  // Fetch full provider details and open edit dialog
  const handleEditProvider = async (providerId: string) => {
    setLoadingProviderId(providerId)
    try {
      // Fetch the full provider template details
      const res = await fetch(`/api/admin/platform-models`)
      if (res.ok) {
        const templates = await res.json()
        const template = templates.find((t: any) => t.id === providerId)
        if (template) {
          setProviderToEdit({
            id: template.id,
            provider: template.provider,
            corresponding_model_name: template.corresponding_model_name,
            base_url: template.base_url,
            weight: providers.find(p => p.id === providerId)?.weight ?? 100,
            is_active: template.is_active,
            key_reference: template.key_reference,
            billing_mode: template.billing_mode,
            billing_enabled: template.billing_enabled,
            usd_cost_per_call: template.usd_cost_per_call,
            input_cost_usd_per_mtok: template.input_cost_usd_per_mtok,
            output_cost_usd_per_mtok: template.output_cost_usd_per_mtok,
            series: template.series,
            // Image input capability
            supports_image_input: template.supports_image_input,
            max_input_images: template.max_input_images,
            // Image output configuration
            size_validation_mode: template.size_validation_mode,
            size_validation_max_width: template.size_validation_max_width,
            size_validation_max_height: template.size_validation_max_height,
            size_validation_multiplier: template.size_validation_multiplier,
            size_validation_enum: template.size_validation_enum,
            size_aspect_ratio_map: template.size_aspect_ratio_map,
            is_multimodal_text_model: template.is_multimodal_text_model,
            // Model spec fields
            context_window: template.context_window,
            max_output_tokens: template.max_output_tokens,
            supports_reasoning: template.supports_reasoning,
            supports_tool_call: template.supports_tool_call,
            supports_structured_output: template.supports_structured_output,
          })
          setEditDialogOpen(true)
        } else {
          toast.error("Provider not found")
        }
      } else {
        throw new Error("Failed to fetch provider details")
      }
    } catch (error) {
      console.error("Failed to fetch provider details:", error)
      toast.error("Failed to load provider details")
    } finally {
      setLoadingProviderId(null)
    }
  }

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
            <DialogTitle>Manage Providers for "{modelName}"</DialogTitle>
            <DialogDescription>
              Configure provider weights and manage template associations
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6">
            {/* Associated Providers */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-base">Associated Providers ({providers.length})</Label>
                {providers.some(p => (healthInfos.get(p.id)?.failures ?? 0) > 0) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={resetAllHealth}
                    disabled={resettingHealthId === "all"}
                    className="h-7 text-xs"
                  >
                    {resettingHealthId === "all" ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-1 h-3 w-3" />
                    )}
                    Reset All Health
                  </Button>
                )}
              </div>

              {loading ? (
                <div className="flex items-center justify-center p-8">
                  <Loader2 className="h-6 w-6 animate-spin" />
                </div>
              ) : providers.length === 0 ? (
                <div className="p-6 text-center border rounded-lg border-dashed space-y-3">
                  <div className="text-muted-foreground">
                    No providers associated.
                  </div>
                  <Button onClick={() => setCreateDialogOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Create Provider
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {providers.map((provider) => (
                    <div
                      key={provider.id}
                      className="p-4 border rounded-lg space-y-3 hover:bg-muted/50 transition-colors"
                    >
                      {/* Header Row */}
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <HealthIndicator
                              failures={healthInfos.get(provider.id)?.failures}
                              threshold={failureThreshold}
                            />
                            <span className="font-medium truncate">{provider.provider}</span>
                            {!provider.is_active && (
                              <Badge variant="secondary" className="text-xs">Inactive</Badge>
                            )}
                            {/* Simulation Badge */}
                            {simulations.has(provider.id) && (
                              <Badge
                                variant="outline"
                                className="bg-amber-500/10 text-amber-600 border-amber-500/50 gap-1"
                              >
                                <FlaskConical className="h-3 w-3" />
                                {simulations.get(provider.id)?.mode === "once"
                                  ? "1x"
                                  : simulations.get(provider.id)?.mode}
                              </Badge>
                            )}
                          </div>
                          <div className="text-sm text-muted-foreground mt-1 truncate">
                            {provider.corresponding_model_name} | {provider.base_url}
                          </div>
                          {healthInfos.get(provider.id)?.latency && (
                            <div className="text-xs text-muted-foreground mt-1">
                              Avg latency: {Math.round(healthInfos.get(provider.id)!.latency!)}ms
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {/* Simulation Control */}
                          {simulations.has(provider.id) ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-amber-500 hover:text-amber-600 hover:bg-amber-500/10"
                              onClick={() => disableSimulation(provider.id)}
                              disabled={simulatingId === provider.id}
                            >
                              {simulatingId === provider.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <X className="h-4 w-4" />
                              )}
                            </Button>
                          ) : (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground hover:text-amber-500"
                                  disabled={simulatingId === provider.id}
                                >
                                  {simulatingId === provider.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <FlaskConical className="h-4 w-4" />
                                  )}
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuLabel>Simulate Failure</DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => enableSimulation(provider.id, "once")}>
                                  Fail once
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => enableSimulation(provider.id, "5min")}>
                                  Fail for 5 minutes
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => enableSimulation(provider.id, "10min")}>
                                  Fail for 10 minutes
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => enableSimulation(provider.id, "60min")}>
                                  Fail for 60 minutes
                                </DropdownMenuItem>
                                {(healthInfos.get(provider.id)?.failures ?? 0) > 0 && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onClick={() => resetProviderHealth(provider.id)}
                                      disabled={resettingHealthId === provider.id}
                                    >
                                      <RefreshCw className="mr-2 h-4 w-4" />
                                      Reset Health Status
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                          {/* Edit Button */}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-primary"
                            onClick={() => handleEditProvider(provider.id)}
                            disabled={loadingProviderId === provider.id}
                          >
                            {loadingProviderId === provider.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Pencil className="h-4 w-4" />
                            )}
                          </Button>
                          {/* Delete Button */}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            onClick={() => {
                              setTemplateToRemove(provider.id)
                              setRemoveDialogOpen(true)
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>

                      {/* Weight Slider */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-sm">Weight</Label>
                          <div className="flex items-center gap-3">
                            <Input
                              type="number"
                              value={getWeight(provider)}
                              onChange={(e) => {
                                const val = Math.max(0, Math.min(100, parseInt(e.target.value) || 0))
                                handleWeightChange(provider.id, val)
                              }}
                              className="w-16 h-7 text-center text-sm"
                              min={0}
                              max={100}
                            />
                            <span className="text-sm text-muted-foreground min-w-[4ch]">
                              → {getActualPercentage(getWeight(provider))}%
                            </span>
                          </div>
                        </div>
                        <Slider
                          value={[getWeight(provider)]}
                          onValueChange={([value]) => handleWeightChange(provider.id, value)}
                          min={0}
                          max={100}
                          step={5}
                          className="w-full"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Add Provider Section */}
            <div className="p-4 border rounded-lg border-dashed space-y-4">
              <Label className="text-sm flex items-center gap-2">
                <Plus className="h-4 w-4" />
                Add Provider
              </Label>

              {/* Create New Provider - Primary Action */}
              <Button
                onClick={() => setCreateDialogOpen(true)}
                className="w-full"
              >
                <Plus className="mr-2 h-4 w-4" />
                Create New Provider
              </Button>

              {/* Link Existing Template - Secondary Action */}
              {availableTemplates.length > 0 && (
                <>
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-background px-2 text-muted-foreground">or link existing</span>
                    </div>
                  </div>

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
                        {availableTemplates.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            <div className="flex flex-col">
                              <span>{t.model_name}</span>
                              <span className="text-xs text-muted-foreground">
                                {t.provider} - {t.corresponding_model_name}
                              </span>
                            </div>
                          </SelectItem>
                        ))}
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
                      variant="outline"
                      onClick={handleAddTemplate}
                      disabled={!selectedTemplateId || submitting}
                    >
                      {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Link className="mr-1 h-4 w-4" />Link</>}
                    </Button>
                  </div>
                </>
              )}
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

      {/* Remove Confirmation Dialog */}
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

      {/* Create Provider Dialog */}
      <ProviderCreateDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        groupId={groupId}
        modelName={modelName}
        modelType={modelType}
        onSuccess={handleCreateSuccess}
        mode="create"
      />

      {/* Edit Provider Dialog */}
      <ProviderCreateDialog
        open={editDialogOpen}
        onOpenChange={(open) => {
          setEditDialogOpen(open)
          if (!open) setProviderToEdit(null)
        }}
        groupId={groupId}
        modelName={modelName}
        modelType={modelType}
        onSuccess={handleEditSuccess}
        mode="edit"
        providerData={providerToEdit}
      />
    </>
  )
}
