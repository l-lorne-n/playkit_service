"use client"

import { useState, useEffect } from "react"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Switch } from "@playkit/ui"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui"
import { Slider } from "@playkit/ui"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@playkit/ui"
import { Loader2, MessageSquare, Image, Mic, Box, Volume2 } from "lucide-react"
import { toast } from "sonner"
import { I18nInput } from "@playkit/ui"
import { type I18nValue } from "@/lib/i18n-utils"
import { IconSelector } from "@/components/shared/icon-selector"
import { ASPECT_RATIO_PRESETS, sizeMapToPresets, getCustomEntries } from "@/lib/aspect-ratio-presets"
import { Checkbox } from "@playkit/ui"

// Model data from list
interface ModelData {
  group_id: string
  model_name: string
  model_type: "text" | "image" | "transcription" | "3d"
  description: string | I18nValue | null
  enable_failover: boolean
  max_failover_attempts: number
  failover_delay_ms: number
  is_active: boolean
  icon: string | null
  // Image input capability
  supports_image_input?: boolean
  max_input_images?: number | null
  // Audio input capability
  supports_audio_input?: boolean
  max_input_audios?: number | null
  // Image output size validation (for image models)
  size_validation_mode?: string | null
  size_validation_max_width?: number | null
  size_validation_max_height?: number | null
  size_validation_multiplier?: number | null
  size_validation_enum?: string[] | null
  size_aspect_ratio_map?: Record<string, string> | null
  // Model unlock/pricing
  requires_unlock?: boolean
  unlock_price_usd?: string | null
}

interface ModelEditFormData {
  modelName: string
  modelType: "text" | "image" | "transcription" | "3d"
  description: I18nValue | string
  enableFailover: boolean
  maxFailoverAttempts: number
  failoverDelayMs: number
  isActive: boolean
  icon: string | null
  // Image input capability
  supportsImageInput: boolean
  maxInputImages: number | undefined
  // Audio input capability
  supportsAudioInput: boolean
  maxInputAudios: number | undefined
  // Image output size validation (for image models)
  sizeValidationMode: "free" | "max" | "multiplier" | "enum" | "aspectRatio"
  sizeValidationMaxWidth: number
  sizeValidationMaxHeight: number
  sizeValidationMultiplier: number
  sizeValidationEnum: string[]
  sizeAspectRatioMap: Record<string, string>
  // Model unlock/pricing
  requiresUnlock: boolean
  unlockPriceUsd: string
}

const MODEL_TYPE_ICONS = {
  text: MessageSquare,
  image: Image,
  transcription: Mic,
  "3d": Box,
}

const MODEL_TYPE_LABELS = {
  text: "Text (Chat)",
  image: "Image",
  transcription: "Transcription",
  "3d": "3D",
}

interface ModelEditDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  model: ModelData | null
  mode: "create" | "edit"
  onSuccess: () => void
}

const defaultFormData: ModelEditFormData = {
  modelName: "",
  modelType: "text",
  description: {},
  enableFailover: true,
  maxFailoverAttempts: 3,
  failoverDelayMs: 500,
  isActive: true,
  icon: null,
  // Image input capability defaults
  supportsImageInput: false,
  maxInputImages: undefined,
  // Audio input capability defaults
  supportsAudioInput: false,
  maxInputAudios: undefined,
  // Image output size validation defaults
  sizeValidationMode: "free",
  sizeValidationMaxWidth: 2048,
  sizeValidationMaxHeight: 2048,
  sizeValidationMultiplier: 8,
  sizeValidationEnum: [],
  sizeAspectRatioMap: {},
  // Model unlock/pricing defaults
  requiresUnlock: false,
  unlockPriceUsd: "",
}

export function ModelEditDialog({
  open,
  onOpenChange,
  model,
  mode,
  onSuccess,
}: ModelEditDialogProps) {
  const [formData, setFormData] = useState<ModelEditFormData>(defaultFormData)
  const [submitting, setSubmitting] = useState(false)

  const isEditMode = mode === "edit"
  const title = isEditMode ? "Edit Model" : "Create Model"
  const description = isEditMode
    ? "Modify the model configuration"
    : "Create a new model with multi-provider support"
  const submitText = isEditMode ? "Save Changes" : "Create Model"

  // Populate form when model changes
  useEffect(() => {
    if (model && isEditMode) {
      setFormData({
        modelName: model.model_name,
        modelType: model.model_type,
        description: model.description || "",
        enableFailover: model.enable_failover,
        maxFailoverAttempts: model.max_failover_attempts,
        failoverDelayMs: model.failover_delay_ms,
        isActive: model.is_active,
        icon: model.icon || null,
        // Image input capability
        supportsImageInput: model.supports_image_input ?? false,
        maxInputImages: model.max_input_images ?? undefined,
        // Audio input capability
        supportsAudioInput: model.supports_audio_input ?? false,
        maxInputAudios: model.max_input_audios ?? undefined,
        // Image output size validation
        sizeValidationMode: (model.size_validation_mode as ModelEditFormData["sizeValidationMode"]) || "free",
        sizeValidationMaxWidth: model.size_validation_max_width ?? 2048,
        sizeValidationMaxHeight: model.size_validation_max_height ?? 2048,
        sizeValidationMultiplier: model.size_validation_multiplier ?? 8,
        sizeValidationEnum: model.size_validation_enum ?? [],
        sizeAspectRatioMap: model.size_aspect_ratio_map ?? {},
        // Model unlock/pricing
        requiresUnlock: model.requires_unlock ?? false,
        unlockPriceUsd: model.unlock_price_usd ?? "",
      })
    } else if (!isEditMode) {
      setFormData(defaultFormData)
    }
  }, [model, isEditMode, open])

  const handleSubmit = async () => {
    if (!formData.modelName.trim()) {
      toast.error("Model name is required")
      return
    }

    setSubmitting(true)
    try {
      if (isEditMode && model) {
        // Update existing model group
        const res = await fetch(`/api/admin/model-groups/${model.group_id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            modelName: formData.modelName,
            modelType: formData.modelType,
            description: formData.description || null,
            enableFailover: formData.enableFailover,
            maxFailoverAttempts: formData.maxFailoverAttempts,
            failoverDelayMs: formData.failoverDelayMs,
            isActive: formData.isActive,
            icon: formData.icon,
            // Image input capability
            supportsImageInput: formData.supportsImageInput,
            maxInputImages: formData.maxInputImages,
            // Audio input capability
            supportsAudioInput: formData.supportsAudioInput,
            maxInputAudios: formData.maxInputAudios,
            // Image output size validation (for image models)
            sizeValidationMode: formData.modelType === "image" ? formData.sizeValidationMode : undefined,
            sizeValidationMaxWidth: formData.modelType === "image" && formData.sizeValidationMode === "max" ? formData.sizeValidationMaxWidth : undefined,
            sizeValidationMaxHeight: formData.modelType === "image" && formData.sizeValidationMode === "max" ? formData.sizeValidationMaxHeight : undefined,
            sizeValidationMultiplier: formData.modelType === "image" && formData.sizeValidationMode === "multiplier" ? formData.sizeValidationMultiplier : undefined,
            sizeValidationEnum: formData.modelType === "image" && formData.sizeValidationMode === "enum" ? formData.sizeValidationEnum : undefined,
            sizeAspectRatioMap: formData.modelType === "image" && formData.sizeValidationMode === "aspectRatio" ? formData.sizeAspectRatioMap : undefined,
            // Model unlock/pricing
            requiresUnlock: formData.requiresUnlock,
            unlockPriceUsd: formData.requiresUnlock && formData.unlockPriceUsd ? formData.unlockPriceUsd : null,
          }),
        })

        if (!res.ok) {
          const error = await res.json()
          throw new Error(error.error || "Failed to update model")
        }

        toast.success("Model updated")
      } else {
        // Create new model group
        const res = await fetch("/api/admin/model-groups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            modelName: formData.modelName,
            modelType: formData.modelType,
            description: formData.description || null,
            enableFailover: formData.enableFailover,
            maxFailoverAttempts: formData.maxFailoverAttempts,
            failoverDelayMs: formData.failoverDelayMs,
            icon: formData.icon,
            // Image input capability
            supportsImageInput: formData.supportsImageInput,
            maxInputImages: formData.maxInputImages,
            // Audio input capability
            supportsAudioInput: formData.supportsAudioInput,
            maxInputAudios: formData.maxInputAudios,
            // Image output size validation (for image models)
            sizeValidationMode: formData.modelType === "image" ? formData.sizeValidationMode : undefined,
            sizeValidationMaxWidth: formData.modelType === "image" && formData.sizeValidationMode === "max" ? formData.sizeValidationMaxWidth : undefined,
            sizeValidationMaxHeight: formData.modelType === "image" && formData.sizeValidationMode === "max" ? formData.sizeValidationMaxHeight : undefined,
            sizeValidationMultiplier: formData.modelType === "image" && formData.sizeValidationMode === "multiplier" ? formData.sizeValidationMultiplier : undefined,
            sizeValidationEnum: formData.modelType === "image" && formData.sizeValidationMode === "enum" ? formData.sizeValidationEnum : undefined,
            sizeAspectRatioMap: formData.modelType === "image" && formData.sizeValidationMode === "aspectRatio" ? formData.sizeAspectRatioMap : undefined,
            // Model unlock/pricing
            requiresUnlock: formData.requiresUnlock,
            unlockPriceUsd: formData.requiresUnlock && formData.unlockPriceUsd ? formData.unlockPriceUsd : null,
          }),
        })

        if (!res.ok) {
          const error = await res.json()
          throw new Error(error.error || "Failed to create model")
        }

        toast.success("Model created")
      }

      onOpenChange(false)
      onSuccess()
    } catch (error) {
      console.error("Failed to save model:", error)
      toast.error(error instanceof Error ? error.message : "Failed to save model")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* Model Name */}
          <div className="space-y-2">
            <Label htmlFor="modelName">Model Name *</Label>
            <Input
              id="modelName"
              value={formData.modelName}
              onChange={(e) => setFormData({ ...formData, modelName: e.target.value })}
              placeholder="e.g., GPT-4o, Claude-3"
            />
            <p className="text-xs text-muted-foreground">
              The model name clients will use in their requests
            </p>
          </div>

          {/* Model Type */}
          <div className="space-y-2">
            <Label htmlFor="modelType">Model Type *</Label>
            <Select
              value={formData.modelType}
              onValueChange={(value: "text" | "image" | "transcription" | "3d") =>
                setFormData({ ...formData, modelType: value })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(MODEL_TYPE_LABELS).map(([type, label]) => {
                  const Icon = MODEL_TYPE_ICONS[type as keyof typeof MODEL_TYPE_ICONS]
                  return (
                    <SelectItem key={type} value={type}>
                      <div className="flex items-center gap-2">
                        <Icon className="h-4 w-4" />
                        <span>{label}</span>
                      </div>
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          </div>

          {/* Description (i18n) */}
          <div className="space-y-2">
            <I18nInput
              label="Description"
              id="description"
              value={formData.description}
              onChange={(value) => setFormData({ ...formData, description: value })}
              multiline
              rows={2}
            />
          </div>

          {/* Icon Selector */}
          <IconSelector
            value={formData.icon}
            onChange={(icon) => setFormData({ ...formData, icon })}
          />

          {/* Failover */}
          <div className="flex items-center justify-between p-3 border rounded-lg">
            <div className="space-y-0.5">
              <Label>Failover</Label>
              <p className="text-xs text-muted-foreground">Enable auto retry on failure</p>
            </div>
            <Switch
              checked={formData.enableFailover}
              onCheckedChange={(checked) =>
                setFormData({ ...formData, enableFailover: checked })
              }
            />
          </div>

          {/* Failover Configuration */}
          {formData.enableFailover && (
            <div className="grid grid-cols-2 gap-4 p-4 bg-muted/50 rounded-lg border">
              <div className="space-y-2">
                <Label htmlFor="maxFailoverAttempts">
                  Max Retry Attempts: {formData.maxFailoverAttempts}
                </Label>
                <Slider
                  id="maxFailoverAttempts"
                  value={[formData.maxFailoverAttempts]}
                  onValueChange={([value]) =>
                    setFormData({ ...formData, maxFailoverAttempts: value })
                  }
                  min={1}
                  max={10}
                  step={1}
                  className="w-full"
                />
                <p className="text-xs text-muted-foreground">1-10 attempts</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="failoverDelayMs">
                  Retry Delay: {formData.failoverDelayMs}ms
                </Label>
                <Slider
                  id="failoverDelayMs"
                  value={[formData.failoverDelayMs]}
                  onValueChange={([value]) =>
                    setFormData({ ...formData, failoverDelayMs: value })
                  }
                  min={0}
                  max={5000}
                  step={100}
                  className="w-full"
                />
                <p className="text-xs text-muted-foreground">0-5000ms</p>
              </div>
            </div>
          )}

          {/* Active Status (Edit mode only) */}
          {isEditMode && (
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div className="space-y-0.5">
                <Label htmlFor="isActive">Active Status</Label>
                <p className="text-xs text-muted-foreground">
                  Inactive models will not be used for routing
                </p>
              </div>
              <Switch
                id="isActive"
                checked={formData.isActive}
                onCheckedChange={(checked) =>
                  setFormData({ ...formData, isActive: checked })
                }
              />
            </div>
          )}

          {/* Model Unlock/Pricing Configuration */}
          <div className="space-y-3 p-4 border rounded-lg border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/20">
            <div className="flex items-center gap-2">
              <span className="text-amber-600 text-lg">💰</span>
              <Label className="text-sm font-medium">Model Unlock Pricing</Label>
            </div>
            
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="requiresUnlock">Requires Unlock</Label>
                <p className="text-xs text-muted-foreground">
                  Developers must purchase to unlock this model for their titles
                </p>
              </div>
              <Switch
                id="requiresUnlock"
                checked={formData.requiresUnlock}
                onCheckedChange={(checked) => setFormData({ ...formData, requiresUnlock: checked })}
              />
            </div>

            {formData.requiresUnlock && (
              <div className="space-y-2">
                <Label htmlFor="unlockPriceUsd" className="text-xs text-muted-foreground">
                  Unlock Price (USD)
                </Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                  <Input
                    id="unlockPriceUsd"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.unlockPriceUsd}
                    onChange={(e) => setFormData({ ...formData, unlockPriceUsd: e.target.value })}
                    placeholder="e.g., 9.99"
                    className="pl-7"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Developer pays this amount to unlock. 80% goes to developer wallet, 20% is platform revenue.
                </p>
              </div>
            )}
          </div>

          {/* Image Input Capability (for text and image models) */}
          {(formData.modelType === "text" || formData.modelType === "image") && (
            <div className="space-y-3 p-4 border rounded-lg">
              <div className="flex items-center gap-2">
                <Image className="h-4 w-4 text-muted-foreground" />
                <Label className="text-sm font-medium">Image Input Capability</Label>
              </div>
              
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label htmlFor="supportsImageInput">Supports Image Input</Label>
                  <p className="text-xs text-muted-foreground">
                    Enable if this model can accept images as input (multimodal)
                  </p>
                </div>
                <Switch
                  id="supportsImageInput"
                  checked={formData.supportsImageInput}
                  onCheckedChange={(checked) => setFormData({ ...formData, supportsImageInput: checked })}
                />
              </div>

              {formData.supportsImageInput && (
                <div className="space-y-2">
                  <Label htmlFor="maxInputImages" className="text-xs text-muted-foreground">Max Input Images</Label>
                  <Input
                    id="maxInputImages"
                    type="number"
                    min={1}
                    value={formData.maxInputImages ?? ""}
                    onChange={(e) => setFormData({ 
                      ...formData, 
                      maxInputImages: e.target.value ? parseInt(e.target.value) : undefined 
                    })}
                    placeholder="Leave empty for unlimited"
                  />
                  <p className="text-xs text-muted-foreground">
                    Maximum number of images the model can accept. Leave empty for no limit.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Audio Input Capability (for text models only - multimodal audio) */}
          {formData.modelType === "text" && (
            <div className="space-y-3 p-4 border rounded-lg">
              <div className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-muted-foreground" />
                <Label className="text-sm font-medium">Audio Input Capability</Label>
              </div>
              
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label htmlFor="supportsAudioInput">Supports Audio Input</Label>
                  <p className="text-xs text-muted-foreground">
                    Enable if this model can accept audio as input (multimodal)
                  </p>
                </div>
                <Switch
                  id="supportsAudioInput"
                  checked={formData.supportsAudioInput}
                  onCheckedChange={(checked) => setFormData({ ...formData, supportsAudioInput: checked })}
                />
              </div>

              {formData.supportsAudioInput && (
                <div className="space-y-2">
                  <Label htmlFor="maxInputAudios" className="text-xs text-muted-foreground">Max Input Audios</Label>
                  <Input
                    id="maxInputAudios"
                    type="number"
                    min={1}
                    value={formData.maxInputAudios ?? ""}
                    onChange={(e) => setFormData({ 
                      ...formData, 
                      maxInputAudios: e.target.value ? parseInt(e.target.value) : undefined 
                    })}
                    placeholder="Leave empty for unlimited"
                  />
                  <p className="text-xs text-muted-foreground">
                    Maximum number of audios the model can accept. Leave empty for no limit.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Image Output Size Configuration (for image models only) */}
          {formData.modelType === "image" && (
            <div className="space-y-3 p-4 border rounded-lg">
              <div className="flex items-center gap-2">
                <Image className="h-4 w-4 text-muted-foreground" />
                <Label className="text-sm font-medium">Image Output Size Configuration</Label>
              </div>

              <div className="space-y-2">
                <Label htmlFor="sizeValidationMode" className="text-xs text-muted-foreground">Size Validation Mode</Label>
                <Select
                  value={formData.sizeValidationMode}
                  onValueChange={(value: ModelEditFormData["sizeValidationMode"]) => setFormData({ ...formData, sizeValidationMode: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="free">Free (Any size)</SelectItem>
                    <SelectItem value="max">Max Dimensions</SelectItem>
                    <SelectItem value="multiplier">Multiplier of N</SelectItem>
                    <SelectItem value="enum">Preset Sizes</SelectItem>
                    <SelectItem value="aspectRatio">Aspect Ratio</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {formData.sizeValidationMode === "max" && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="maxWidth" className="text-xs text-muted-foreground">Max Width</Label>
                    <Input
                      id="maxWidth"
                      type="number"
                      value={formData.sizeValidationMaxWidth}
                      onChange={(e) => setFormData({ ...formData, sizeValidationMaxWidth: parseInt(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="maxHeight" className="text-xs text-muted-foreground">Max Height</Label>
                    <Input
                      id="maxHeight"
                      type="number"
                      value={formData.sizeValidationMaxHeight}
                      onChange={(e) => setFormData({ ...formData, sizeValidationMaxHeight: parseInt(e.target.value) || 0 })}
                    />
                  </div>
                </div>
              )}

              {formData.sizeValidationMode === "multiplier" && (
                <div className="space-y-2">
                  <Label htmlFor="multiplier" className="text-xs text-muted-foreground">
                    Size Multiplier (dimensions must be multiples of this value)
                  </Label>
                  <Input
                    id="multiplier"
                    type="number"
                    value={formData.sizeValidationMultiplier}
                    onChange={(e) => setFormData({ ...formData, sizeValidationMultiplier: parseInt(e.target.value) || 8 })}
                  />
                </div>
              )}

              {formData.sizeValidationMode === "enum" && (
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground">Allowed Sizes (one per line, format: WxH)</Label>
                  <textarea
                    className="w-full min-h-[80px] px-3 py-2 border rounded-md text-sm"
                    value={formData.sizeValidationEnum.join("\n")}
                    onChange={(e) => setFormData({ 
                      ...formData, 
                      sizeValidationEnum: e.target.value.split("\n").filter(s => s.trim()) 
                    })}
                    placeholder="1024x1024&#10;1024x1792&#10;1792x1024"
                  />
                </div>
              )}

              {formData.sizeValidationMode === "aspectRatio" && (
                <div className="space-y-4">
                  {/* Preset Aspect Ratios */}
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Preset Aspect Ratios</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {Object.entries(ASPECT_RATIO_PRESETS).map(([ratio, defaultSize]) => {
                        const selectedRatios = sizeMapToPresets(formData.sizeAspectRatioMap)
                        const isSelected = selectedRatios.includes(ratio)
                        
                        return (
                          <div key={ratio} className="flex items-center space-x-2">
                            <Checkbox
                              id={`ratio-${ratio}`}
                              checked={isSelected}
                              onCheckedChange={(checked) => {
                                const customEntries = getCustomEntries(formData.sizeAspectRatioMap)
                                const newMap = { ...customEntries }
                                
                                if (checked) {
                                  // Add this ratio with its default size
                                  newMap[defaultSize] = ratio
                                }
                                // If unchecked, it's already excluded since we started from customEntries
                                
                                // Add back other selected presets
                                for (const r of selectedRatios) {
                                  if (r !== ratio && checked || r !== ratio) {
                                    const size = ASPECT_RATIO_PRESETS[r]
                                    if (size && (r !== ratio || checked)) {
                                      if (r !== ratio) newMap[size] = r
                                    }
                                  }
                                }
                                
                                // Simpler logic: rebuild from scratch
                                const rebuiltMap: Record<string, string> = { ...customEntries }
                                const newSelectedRatios = checked 
                                  ? [...selectedRatios.filter(r => r !== ratio), ratio]
                                  : selectedRatios.filter(r => r !== ratio)
                                
                                for (const r of newSelectedRatios) {
                                  const size = ASPECT_RATIO_PRESETS[r]
                                  if (size) rebuiltMap[size] = r
                                }
                                
                                setFormData({ ...formData, sizeAspectRatioMap: rebuiltMap })
                              }}
                            />
                            <label
                              htmlFor={`ratio-${ratio}`}
                              className="text-sm cursor-pointer select-none"
                            >
                              {ratio} <span className="text-muted-foreground">({defaultSize})</span>
                            </label>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Custom Aspect Ratios */}
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">
                      Custom Aspect Ratios (optional, format: WxH=ratio, one per line)
                    </Label>
                    <textarea
                      className="w-full min-h-[60px] px-3 py-2 border rounded-md text-sm"
                      value={Object.entries(getCustomEntries(formData.sizeAspectRatioMap))
                        .map(([size, ratio]) => `${size}=${ratio}`)
                        .join("\n")}
                      onChange={(e) => {
                        // Parse custom entries
                        const customMap: Record<string, string> = {}
                        e.target.value.split("\n").forEach(line => {
                          const [size, ratio] = line.split("=").map(s => s.trim())
                          if (size && ratio) customMap[size] = ratio
                        })
                        
                        // Keep selected presets
                        const selectedRatios = sizeMapToPresets(formData.sizeAspectRatioMap)
                        const rebuiltMap: Record<string, string> = { ...customMap }
                        for (const r of selectedRatios) {
                          const size = ASPECT_RATIO_PRESETS[r]
                          if (size) rebuiltMap[size] = r
                        }
                        
                        setFormData({ ...formData, sizeAspectRatioMap: rebuiltMap })
                      }}
                      placeholder="1920x1080=16:9&#10;2560x1440=16:9"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={submitting || !formData.modelName.trim()}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {submitText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
