"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Checkbox } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Slider } from "@playkit/ui"
import { Popover, PopoverContent, PopoverTrigger } from "@playkit/ui"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@playkit/ui"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@playkit/ui"
import { Loader2, Plus, Check, ChevronsUpDown, ImageIcon, RefreshCw } from "lucide-react"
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
import { Switch } from "@playkit/ui"
import { toast } from "sonner"
import { PREDEFINED_PROVIDERS } from "@/lib/provider-definitions"

// Provider data for editing
export interface ProviderData {
  id: string
  provider: string
  corresponding_model_name: string
  base_url: string
  weight: number
  is_active: boolean
  key_reference?: string
  billing_mode?: string
  billing_enabled?: boolean
  usd_cost_per_call?: number
  input_cost_usd_per_mtok?: number
  output_cost_usd_per_mtok?: number
  series?: string
  // Image input capability
  supports_image_input?: boolean
  max_input_images?: number | null
  // Image output configuration
  size_validation_mode?: string | null
  size_validation_max_width?: number | null
  size_validation_max_height?: number | null
  size_validation_multiplier?: number | null
  size_validation_enum?: string[] | null
  size_aspect_ratio_map?: Record<string, string> | null
  // Multimodal text model (uses text API but outputs images)
  is_multimodal_text_model?: boolean
  // Model spec fields
  context_window?: number | null
  max_output_tokens?: number | null
  supports_reasoning?: boolean
  supports_tool_call?: boolean
  supports_structured_output?: boolean
}

interface ProviderCreateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupId: string
  modelName: string
  modelType: "text" | "image" | "transcription" | "3d"
  onSuccess: () => void
  // Edit mode props
  mode?: "create" | "edit"
  providerData?: ProviderData | null
}

interface FormData {
  correspondingModelName: string
  provider: string
  baseUrl: string
  keyType: "direct" | "reference"
  apiKey: string
  keyReference: string
  billingMode: "token" | "call" | "hybrid"
  billingEnabled: boolean
  usdCostPerCall: number
  inputCostUsdPerMtok: number
  outputCostUsdPerMtok: number
  weight: number
  series: string
  // Image input capability (for text and image models)
  supportsImageInput: boolean
  maxInputImages: number | undefined
  // Image output configuration (for image models only)
  sizeValidationMode: "free" | "max" | "multiplier" | "enum" | "aspectRatio"
  sizeValidationMaxWidth: number
  sizeValidationMaxHeight: number
  sizeValidationMultiplier: number
  sizeValidationEnum: string[]
  sizeAspectRatioMap: Record<string, string>
  // Multimodal text model (uses text API but outputs images, e.g., GPT-4o)
  isMultimodalTextModel: boolean
  // Model spec fields (synced from models.dev)
  contextWindow: number | undefined
  maxOutputTokens: number | undefined
  supportsReasoning: boolean
  supportsToolCall: boolean
  supportsStructuredOutput: boolean
}

const defaultFormData: FormData = {
  correspondingModelName: "",
  provider: "openai",
  baseUrl: "",
  keyType: "reference",
  apiKey: "",
  keyReference: "",
  billingMode: "token",
  billingEnabled: true,
  usdCostPerCall: 0.01,
  inputCostUsdPerMtok: 0.002,
  outputCostUsdPerMtok: 0.01,
  weight: 100,
  series: "",
  // Image input capability defaults
  supportsImageInput: false,
  maxInputImages: undefined,
  // Image output configuration defaults
  sizeValidationMode: "free",
  sizeValidationMaxWidth: 2048,
  sizeValidationMaxHeight: 2048,
  sizeValidationMultiplier: 8,
  sizeValidationEnum: [],
  sizeAspectRatioMap: {},
  // Multimodal text model default
  isMultimodalTextModel: false,
  // Model spec defaults
  contextWindow: undefined,
  maxOutputTokens: undefined,
  supportsReasoning: false,
  supportsToolCall: false,
  supportsStructuredOutput: false,
}

// Format key description with expiry status
function formatKeyDescription(key: any) {
  const getExpiryStatus = () => {
    if (!key.expires_at) return { status: 'valid' }
    const expiryDate = new Date(key.expires_at)
    const now = new Date()
    const diffTime = expiryDate.getTime() - now.getTime()
    const daysRemaining = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    if (daysRemaining <= 0) return { status: 'expired', message: 'Expired' }
    if (daysRemaining <= 15) return { status: 'warning', message: `${daysRemaining} days left` }
    return { status: 'valid', message: `${daysRemaining} days left` }
  }
  const expiryStatus = getExpiryStatus()
  let description = key.description || key.key_name
  if (expiryStatus.message) {
    description += ` (${expiryStatus.message})`
  }
  return { description, status: expiryStatus.status }
}

export function ProviderCreateDialog({
  open,
  onOpenChange,
  groupId,
  modelName,
  modelType,
  onSuccess,
  mode = "create",
  providerData = null,
}: ProviderCreateDialogProps) {
  const [formData, setFormData] = useState<FormData>(defaultFormData)
  const [submitting, setSubmitting] = useState(false)
  const [availableVaultKeys, setAvailableVaultKeys] = useState<any[]>([])
  const [vaultKeysLoading, setVaultKeysLoading] = useState(false)
  const [availableSeries, setAvailableSeries] = useState<string[]>([])
  const [seriesComboOpen, setSeriesComboOpen] = useState(false)

  const isEditMode = mode === "edit"

  // models.dev sync state
  const [syncConfirmOpen, setSyncConfirmOpen] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [syncPreview, setSyncPreview] = useState<{
    inputCostPerMtok: number
    outputCostPerMtok: number
    contextWindow: number | null
    maxOutputTokens: number | null
    supportsReasoning: boolean
    supportsToolCall: boolean
    supportsStructuredOutput: boolean
  } | null>(null)

  const handleSyncFromModelsDev = async () => {
    const modelId = formData.correspondingModelName || modelName
    if (!modelId) {
      toast.error("No model name to look up")
      return
    }
    setSyncing(true)
    try {
      const params = new URLSearchParams({ model: modelId })
      if (formData.provider) params.set("provider", formData.provider)
      const res = await fetch(`/api/admin/models-dev/lookup?${params}`)
      if (!res.ok) throw new Error("Lookup failed")
      const data = await res.json()
      if (!data.found || !data.model) {
        toast.error(`"${modelId}" not found on models.dev`)
        return
      }
      // Show preview for confirmation
      setSyncPreview({
        inputCostPerMtok: data.model.inputCostPerMtok,
        outputCostPerMtok: data.model.outputCostPerMtok,
        contextWindow: data.model.contextWindow,
        maxOutputTokens: data.model.maxOutputTokens,
        supportsReasoning: data.model.supportsReasoning,
        supportsToolCall: data.model.supportsToolCall,
        supportsStructuredOutput: data.model.supportsStructuredOutput,
      })
      setSyncConfirmOpen(true)
    } catch {
      toast.error("Failed to fetch from models.dev")
    } finally {
      setSyncing(false)
    }
  }

  const applySyncData = () => {
    if (!syncPreview) return
    setFormData((prev) => ({
      ...prev,
      inputCostUsdPerMtok: syncPreview.inputCostPerMtok,
      outputCostUsdPerMtok: syncPreview.outputCostPerMtok,
      contextWindow: syncPreview.contextWindow ?? undefined,
      maxOutputTokens: syncPreview.maxOutputTokens ?? undefined,
      supportsReasoning: syncPreview.supportsReasoning,
      supportsToolCall: syncPreview.supportsToolCall,
      supportsStructuredOutput: syncPreview.supportsStructuredOutput,
    }))
    setSyncConfirmOpen(false)
    setSyncPreview(null)
    toast.success("Specs synced from models.dev — click Save to apply")
  }

  // Reset form when dialog opens
  useEffect(() => {
    if (open) {
      if (isEditMode && providerData) {
        // Populate form with existing provider data
        setFormData({
          correspondingModelName: providerData.corresponding_model_name || "",
          provider: providerData.provider || "openai",
          baseUrl: providerData.base_url || "",
          keyType: providerData.key_reference ? "reference" : "direct",
          apiKey: "", // Don't show existing API key for security
          keyReference: providerData.key_reference || "",
          billingMode: (providerData.billing_mode as "token" | "call" | "hybrid") || "token",
          billingEnabled: providerData.billing_enabled ?? true,
          usdCostPerCall: providerData.usd_cost_per_call ?? 0.01,
          inputCostUsdPerMtok: providerData.input_cost_usd_per_mtok ?? 0.002,
          outputCostUsdPerMtok: providerData.output_cost_usd_per_mtok ?? 0.01,
          weight: providerData.weight ?? 100,
          series: providerData.series || modelName,
          // Image input capability
          supportsImageInput: providerData.supports_image_input ?? false,
          maxInputImages: providerData.max_input_images ?? undefined,
          // Image output configuration
          sizeValidationMode: (providerData.size_validation_mode as FormData["sizeValidationMode"]) || "free",
          sizeValidationMaxWidth: providerData.size_validation_max_width ?? 2048,
          sizeValidationMaxHeight: providerData.size_validation_max_height ?? 2048,
          sizeValidationMultiplier: providerData.size_validation_multiplier ?? 8,
          sizeValidationEnum: providerData.size_validation_enum ?? [],
          sizeAspectRatioMap: providerData.size_aspect_ratio_map ?? {},
          // Multimodal text model
          isMultimodalTextModel: providerData.is_multimodal_text_model ?? false,
          // Model spec fields
          contextWindow: providerData.context_window ?? undefined,
          maxOutputTokens: providerData.max_output_tokens ?? undefined,
          supportsReasoning: providerData.supports_reasoning ?? false,
          supportsToolCall: providerData.supports_tool_call ?? false,
          supportsStructuredOutput: providerData.supports_structured_output ?? false,
        })
      } else {
        setFormData({
          ...defaultFormData,
          series: modelName, // Default series to model name
        })
      }
    }
  }, [open, modelName, isEditMode, providerData])

  // Fetch vault keys when provider changes
  const fetchVaultKeys = useCallback(async (provider: string) => {
    if (!provider) return
    setVaultKeysLoading(true)
    try {
      const res = await fetch(`/api/admin/key-vault?provider=${provider}`)
      if (res.ok) {
        const keys = await res.json()
        setAvailableVaultKeys(keys)
      }
    } catch (error) {
      console.error("Failed to fetch vault keys:", error)
    } finally {
      setVaultKeysLoading(false)
    }
  }, [])

  // Fetch keys when provider changes
  useEffect(() => {
    if (formData.keyType === "reference" && formData.provider) {
      fetchVaultKeys(formData.provider)
    }
  }, [formData.provider, formData.keyType, fetchVaultKeys])

  // Fetch available series for combobox
  useEffect(() => {
    const fetchSeries = async () => {
      try {
        const res = await fetch("/api/admin/platform-models")
        if (res.ok) {
          const templates = await res.json()
          const seriesSet = new Set<string>()
          templates.forEach((t: any) => {
            if (t.series) seriesSet.add(t.series)
          })
          setAvailableSeries(Array.from(seriesSet).sort())
        }
      } catch (error) {
        console.error("Failed to fetch series:", error)
      }
    }
    if (open) {
      fetchSeries()
    }
  }, [open])

  // Handle provider change - update base URL
  const handleProviderChange = (provider: string) => {
    const providerConfig = PREDEFINED_PROVIDERS[provider as keyof typeof PREDEFINED_PROVIDERS]
    setFormData({
      ...formData,
      provider,
      baseUrl: providerConfig?.native ? "" : (providerConfig?.baseUrl || ""),
      keyReference: "", // Reset key reference when provider changes
    })
  }

  const handleSubmit = async () => {
    // Validation
    if (!formData.correspondingModelName.trim()) {
      toast.error("Actual model name is required")
      return
    }
    if (!formData.provider) {
      toast.error("Provider is required")
      return
    }
    // For edit mode, only validate key if user is changing it
    if (!isEditMode) {
      if (formData.keyType === "reference" && !formData.keyReference) {
        toast.error("Key reference is required")
        return
      }
      if (formData.keyType === "direct" && !formData.apiKey) {
        toast.error("API key is required")
        return
      }
    } else {
      // In edit mode, validate only if user changed key type or provided new values
      if (formData.keyType === "reference" && !formData.keyReference) {
        toast.error("Key reference is required")
        return
      }
      // For direct key in edit mode, only require if user is changing from reference to direct
      if (formData.keyType === "direct" && !formData.apiKey && providerData?.key_reference) {
        toast.error("API key is required when switching from key reference to direct key")
        return
      }
    }

    setSubmitting(true)
    try {
      if (isEditMode && providerData) {
        // Update existing provider
        const res = await fetch(`/api/admin/platform-models/${providerData.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            modelName,
            correspondingModelName: formData.correspondingModelName,
            provider: formData.provider,
            baseUrl: formData.baseUrl || PREDEFINED_PROVIDERS[formData.provider as keyof typeof PREDEFINED_PROVIDERS]?.baseUrl || "",
            keyType: formData.keyType,
            // Only send apiKey if user provided a new one
            apiKey: formData.keyType === "direct" && formData.apiKey ? formData.apiKey : undefined,
            keyReference: formData.keyType === "reference" ? formData.keyReference : undefined,
            billingMode: formData.billingMode,
            billingEnabled: formData.billingEnabled,
            creditPerCall: 0, // Required by API
            usdCostPerCall: formData.usdCostPerCall,
            inputCostUsdPerMtok: formData.inputCostUsdPerMtok,
            outputCostUsdPerMtok: formData.outputCostUsdPerMtok,
            series: formData.series || modelName,
            modelType, // Pass model type to prevent incorrect reset
            // Image input capability
            supportsImageInput: formData.supportsImageInput,
            maxInputImages: formData.maxInputImages,
            // Image output configuration (for image models)
            sizeValidationMode: modelType === "image" ? formData.sizeValidationMode : undefined,
            sizeValidationMaxWidth: modelType === "image" && formData.sizeValidationMode === "max" ? formData.sizeValidationMaxWidth : undefined,
            sizeValidationMaxHeight: modelType === "image" && formData.sizeValidationMode === "max" ? formData.sizeValidationMaxHeight : undefined,
            sizeValidationMultiplier: modelType === "image" && formData.sizeValidationMode === "multiplier" ? formData.sizeValidationMultiplier : undefined,
            sizeValidationEnum: modelType === "image" && formData.sizeValidationMode === "enum" ? formData.sizeValidationEnum : undefined,
            sizeAspectRatioMap: modelType === "image" && formData.sizeValidationMode === "aspectRatio" ? formData.sizeAspectRatioMap : undefined,
            // Multimodal text model (for image models that use text API)
            isMultimodalTextModel: modelType === "image" ? formData.isMultimodalTextModel : undefined,
            // Model spec fields
            contextWindow: formData.contextWindow || null,
            maxOutputTokens: formData.maxOutputTokens || null,
            supportsReasoning: formData.supportsReasoning,
            supportsToolCall: formData.supportsToolCall,
            supportsStructuredOutput: formData.supportsStructuredOutput,
          }),
        })

        if (!res.ok) {
          const error = await res.json()
          throw new Error(error.error || "Failed to update provider")
        }

        // Update weight separately via model-groups API
        const weightRes = await fetch(`/api/admin/model-groups/${groupId}/templates/${providerData.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ weight: formData.weight }),
        })

        if (!weightRes.ok) {
          console.warn("Failed to update weight, but provider was updated")
        }

        toast.success("Provider updated successfully")
      } else {
        // Create new provider
        const res = await fetch("/api/admin/platform-models", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            modelName,
            correspondingModelName: formData.correspondingModelName,
            provider: formData.provider,
            baseUrl: formData.baseUrl || PREDEFINED_PROVIDERS[formData.provider as keyof typeof PREDEFINED_PROVIDERS]?.baseUrl || "",
            keyType: formData.keyType,
            apiKey: formData.keyType === "direct" ? formData.apiKey : undefined,
            keyReference: formData.keyType === "reference" ? formData.keyReference : undefined,
            billingMode: formData.billingMode,
            billingEnabled: formData.billingEnabled,
            usdCostPerCall: formData.usdCostPerCall,
            inputCostUsdPerMtok: formData.inputCostUsdPerMtok,
            outputCostUsdPerMtok: formData.outputCostUsdPerMtok,
            modelType,
            series: formData.series || modelName,
            groupId,
            weight: formData.weight,
            // Image input capability
            supportsImageInput: formData.supportsImageInput,
            maxInputImages: formData.maxInputImages,
            // Image output configuration (for image models)
            sizeValidationMode: modelType === "image" ? formData.sizeValidationMode : undefined,
            sizeValidationMaxWidth: modelType === "image" && formData.sizeValidationMode === "max" ? formData.sizeValidationMaxWidth : undefined,
            sizeValidationMaxHeight: modelType === "image" && formData.sizeValidationMode === "max" ? formData.sizeValidationMaxHeight : undefined,
            sizeValidationMultiplier: modelType === "image" && formData.sizeValidationMode === "multiplier" ? formData.sizeValidationMultiplier : undefined,
            sizeValidationEnum: modelType === "image" && formData.sizeValidationMode === "enum" ? formData.sizeValidationEnum : undefined,
            sizeAspectRatioMap: modelType === "image" && formData.sizeValidationMode === "aspectRatio" ? formData.sizeAspectRatioMap : undefined,
            // Multimodal text model (for image models that use text API)
            isMultimodalTextModel: modelType === "image" ? formData.isMultimodalTextModel : undefined,
          }),
        })

        if (!res.ok) {
          const error = await res.json()
          throw new Error(error.error || "Failed to create provider")
        }

        toast.success("Provider created successfully")
      }

      onOpenChange(false)
      onSuccess()
    } catch (error) {
      console.error(`Failed to ${isEditMode ? "update" : "create"} provider:`, error)
      toast.error(error instanceof Error ? error.message : `Failed to ${isEditMode ? "update" : "create"} provider`)
    } finally {
      setSubmitting(false)
    }
  }

  // Get available providers for this model type
  const availableProviders = Object.entries(PREDEFINED_PROVIDERS)
    .filter(([_, config]) =>
      (config.supportedModelTypes as readonly string[])?.includes(modelType)
    )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditMode ? `Edit Provider for "${modelName}"` : `Create Provider for "${modelName}"`}
          </DialogTitle>
          <DialogDescription>
            {isEditMode
              ? "Update provider configuration for this model"
              : "Add a new provider configuration for this model"}
          </DialogDescription>
          {isEditMode && (
            <Button
              variant="outline"
              size="sm"
              className="mt-2 w-fit"
              onClick={handleSyncFromModelsDev}
              disabled={syncing}
            >
              {syncing ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <RefreshCw className="mr-2 h-3 w-3" />}
              Sync from models.dev
            </Button>
          )}
        </DialogHeader>

        <div className="space-y-4">
          {/* Provider Selection */}
          <div className="space-y-2">
            <Label>Provider *</Label>
            <Select value={formData.provider} onValueChange={handleProviderChange}>
              <SelectTrigger>
                <SelectValue placeholder="Select provider" />
              </SelectTrigger>
              <SelectContent>
                {availableProviders.map(([key, config]) => (
                  <SelectItem key={key} value={key}>{config.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Actual Model Name */}
          <div className="space-y-2">
            <Label htmlFor="correspondingModelName">Actual Model Name *</Label>
            <Input
              id="correspondingModelName"
              value={formData.correspondingModelName}
              onChange={(e) => setFormData({ ...formData, correspondingModelName: e.target.value })}
              placeholder="e.g., gpt-4o-2024-08-06"
            />
            <p className="text-xs text-muted-foreground">
              The actual model identifier used by the provider's API
            </p>
          </div>

          {/* Base URL */}
          <div className="space-y-2">
            <Label htmlFor="baseUrl">Base URL</Label>
            <Input
              id="baseUrl"
              value={formData.baseUrl}
              onChange={(e) => setFormData({ ...formData, baseUrl: e.target.value })}
              placeholder={PREDEFINED_PROVIDERS[formData.provider as keyof typeof PREDEFINED_PROVIDERS]?.native
                ? "Not required for native provider"
                : "https://api.openai.com/v1"}
              disabled={PREDEFINED_PROVIDERS[formData.provider as keyof typeof PREDEFINED_PROVIDERS]?.native}
            />
          </div>

          {/* API Key Configuration */}
          <div className="space-y-3 p-4 border rounded-lg">
            <Label className="text-sm font-medium">API Key Configuration *</Label>

            <div className="space-y-2">
              <Select
                value={formData.keyType}
                onValueChange={(value: "direct" | "reference") => setFormData({ ...formData, keyType: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="reference">Use Key Vault Reference</SelectItem>
                  <SelectItem value="direct">Direct API Key</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {formData.keyType === "reference" ? (
              <div className="space-y-2">
                <Select
                  value={formData.keyReference || undefined}
                  onValueChange={(value) => setFormData({ ...formData, keyReference: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={vaultKeysLoading ? "Loading..." : "Select key"} />
                  </SelectTrigger>
                  <SelectContent>
                    {vaultKeysLoading ? (
                      <div className="flex items-center justify-center p-2 text-sm text-muted-foreground">
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />Loading...
                      </div>
                    ) : availableVaultKeys.length === 0 ? (
                      <div className="p-2 text-center text-sm text-muted-foreground">
                        No keys available for this provider
                      </div>
                    ) : (
                      availableVaultKeys
                        .filter(key => key.is_active)
                        .map((key) => {
                          const keyInfo = formatKeyDescription(key)
                          const keyReference = `${key.provider}:${key.key_name}`
                          return (
                            <SelectItem
                              key={key.id}
                              value={keyReference}
                              className={keyInfo.status === 'expired' ? 'text-red-500' : keyInfo.status === 'warning' ? 'text-amber-600' : ''}
                            >
                              <div className="flex flex-col">
                                <span className="font-medium">{key.key_name}</span>
                                <span className="text-xs text-muted-foreground">{keyInfo.description}</span>
                              </div>
                            </SelectItem>
                          )
                        })
                    )}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="space-y-2">
                <Input
                  type="password"
                  value={formData.apiKey}
                  onChange={(e) => setFormData({ ...formData, apiKey: e.target.value })}
                  placeholder="Enter API key"
                />
              </div>
            )}
          </div>

          {/* Billing Configuration */}
          <div className="space-y-3 p-4 border rounded-lg">
            <Label className="text-sm font-medium">Billing Configuration</Label>

            <div className="space-y-2">
              <Label htmlFor="billingMode" className="text-xs text-muted-foreground">Billing Mode</Label>
              <Select
                value={formData.billingMode}
                onValueChange={(value: "token" | "call" | "hybrid") => setFormData({ ...formData, billingMode: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="token">Token-based</SelectItem>
                  <SelectItem value="call">Per-call</SelectItem>
                  <SelectItem value="hybrid">Hybrid</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {(formData.billingMode === "call" || formData.billingMode === "hybrid") && (
              <div className="space-y-2">
                <Label htmlFor="usdCostPerCall" className="text-xs text-muted-foreground">Cost per Call ($)</Label>
                <Input
                  id="usdCostPerCall"
                  type="number"
                  step="0.001"
                  value={formData.usdCostPerCall}
                  onChange={(e) => setFormData({ ...formData, usdCostPerCall: parseFloat(e.target.value) || 0 })}
                />
              </div>
            )}

            {(formData.billingMode === "token" || formData.billingMode === "hybrid") && (
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="inputCost" className="text-xs text-muted-foreground">Input ($/1M tokens)</Label>
                  <Input
                    id="inputCost"
                    type="number"
                    step="0.0001"
                    value={formData.inputCostUsdPerMtok}
                    onChange={(e) => setFormData({ ...formData, inputCostUsdPerMtok: parseFloat(e.target.value) || 0 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="outputCost" className="text-xs text-muted-foreground">Output ($/1M tokens)</Label>
                  <Input
                    id="outputCost"
                    type="number"
                    step="0.0001"
                    value={formData.outputCostUsdPerMtok}
                    onChange={(e) => setFormData({ ...formData, outputCostUsdPerMtok: parseFloat(e.target.value) || 0 })}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center space-x-2 pt-2">
              <Checkbox
                id="billingEnabled"
                checked={formData.billingEnabled}
                onCheckedChange={(checked) => setFormData({ ...formData, billingEnabled: !!checked })}
              />
              <Label htmlFor="billingEnabled" className="text-sm">
                Enable billing for this provider
              </Label>
            </div>
          </div>

          {/* Weight */}
          <div className="space-y-3 p-4 border rounded-lg">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-medium">Weight</Label>
              <span className="text-sm font-mono bg-muted px-2 py-1 rounded">{formData.weight}</span>
            </div>
            <Slider
              value={[formData.weight]}
              onValueChange={([value]) => setFormData({ ...formData, weight: value })}
              min={0}
              max={100}
              step={5}
            />
            <p className="text-xs text-muted-foreground">
              Weight determines traffic distribution. Set to 0 for failover-only.
            </p>
          </div>

          {/* Multimodal Text Model (for image models only) */}
          {modelType === "image" && (
            <div className="space-y-3 p-4 border rounded-lg">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="text-sm font-medium">Multimodal Text Model</Label>
                  <p className="text-xs text-muted-foreground">
                    Enable for models like GPT-4o that use text/chat API but output images
                  </p>
                </div>
                <Switch
                  checked={formData.isMultimodalTextModel}
                  onCheckedChange={(checked) => setFormData({ ...formData, isMultimodalTextModel: checked })}
                />
              </div>
              {formData.isMultimodalTextModel && (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  This provider will use generateText() API instead of generateImage() API. Images will be extracted from the response files.
                </p>
              )}
            </div>
          )}

          {/* Series (select or type) */}
          <div className="space-y-2">
            <Label>Series</Label>
            <Popover open={seriesComboOpen} onOpenChange={setSeriesComboOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={seriesComboOpen}
                  className="w-full justify-between font-normal"
                >
                  {formData.series || modelName || "Select or type series..."}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-full p-0" align="start">
                <Command>
                  <CommandInput
                    placeholder="Search or type new series..."
                    onValueChange={(value) => {
                      // Allow typing custom series
                      if (value && !availableSeries.includes(value)) {
                        setFormData({ ...formData, series: value })
                      }
                    }}
                  />
                  <CommandList>
                    <CommandEmpty>
                      <div className="px-2 py-1.5 text-sm">
                        Press enter to use typed value
                      </div>
                    </CommandEmpty>
                    <CommandGroup>
                      {availableSeries.map((series) => (
                        <CommandItem
                          key={series}
                          value={series}
                          onSelect={() => {
                            setFormData({ ...formData, series })
                            setSeriesComboOpen(false)
                          }}
                        >
                          <Check
                            className={`mr-2 h-4 w-4 ${
                              formData.series === series ? "opacity-100" : "opacity-0"
                            }`}
                          />
                          {series}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            <p className="text-xs text-muted-foreground">
              Model series for grouping in marketplace (defaults to model name)
            </p>
          </div>

        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isEditMode ? "Update Provider" : "Create Provider"}
          </Button>
        </DialogFooter>
      </DialogContent>

      {/* Sync confirmation dialog */}
      <AlertDialog open={syncConfirmOpen} onOpenChange={setSyncConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sync from models.dev</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p>The following values will be applied to the form:</p>
                {syncPreview && (
                  <div className="rounded-md border p-3 text-sm font-mono space-y-1">
                    <div>Input: <span className="font-semibold">${syncPreview.inputCostPerMtok}</span>/1M tokens</div>
                    <div>Output: <span className="font-semibold">${syncPreview.outputCostPerMtok}</span>/1M tokens</div>
                    {syncPreview.contextWindow && <div>Context Window: <span className="font-semibold">{(syncPreview.contextWindow / 1000).toFixed(0)}k</span></div>}
                    {syncPreview.maxOutputTokens && <div>Max Output: <span className="font-semibold">{(syncPreview.maxOutputTokens / 1000).toFixed(0)}k</span></div>}
                    <div className="flex gap-3 pt-1">
                      {syncPreview.supportsReasoning && <span className="text-xs bg-muted px-1.5 py-0.5 rounded">reasoning</span>}
                      {syncPreview.supportsToolCall && <span className="text-xs bg-muted px-1.5 py-0.5 rounded">tool_call</span>}
                      {syncPreview.supportsStructuredOutput && <span className="text-xs bg-muted px-1.5 py-0.5 rounded">structured_output</span>}
                    </div>
                  </div>
                )}
                <p className="text-muted-foreground">You still need to click Save after syncing.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={applySyncData}>Apply</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  )
}
