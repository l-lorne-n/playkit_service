"use client"

import { useState } from "react"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Switch } from "@playkit/ui"
import { Textarea } from "@playkit/ui"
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
import { Loader2, MessageSquare, Image, Mic, Box } from "lucide-react"

export type FormMode = "create" | "edit"

export interface ModelGroupFormData {
  modelName: string
  modelType: "text" | "image" | "transcription" | "3d"
  description: string
  enableFailover: boolean
  maxFailoverAttempts: number
  failoverDelayMs: number
  isActive?: boolean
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

interface ModelGroupFormDialogProps {
  mode: FormMode
  open: boolean
  onOpenChange: (open: boolean) => void
  formData: ModelGroupFormData
  setFormData: (data: ModelGroupFormData) => void
  onSubmit: () => void
  submitting: boolean
}

export function ModelGroupFormDialog({
  mode,
  open,
  onOpenChange,
  formData,
  setFormData,
  onSubmit,
  submitting,
}: ModelGroupFormDialogProps) {
  const isEditMode = mode === "edit"

  const title = isEditMode ? "Edit Provider Group" : "Create Provider Group"
  const description = isEditMode
    ? "Modify the provider group configuration"
    : "Create a new multi-provider model group"
  const submitText = isEditMode ? "Save Changes" : "Create Group"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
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

          {/* Model Type & Failover Toggle */}
          <div className="grid grid-cols-2 gap-4">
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

            <div className="space-y-2">
              <Label>Failover</Label>
              <div className="flex items-center space-x-2 pt-2">
                <Switch
                  checked={formData.enableFailover}
                  onCheckedChange={(checked) =>
                    setFormData({ ...formData, enableFailover: checked })
                  }
                />
                <span className="text-sm">
                  {formData.enableFailover ? "Enabled" : "Disabled"}
                </span>
              </div>
            </div>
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

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Optional description for this provider group..."
              rows={2}
            />
          </div>

          {/* Active Status (Edit mode only) */}
          {isEditMode && (
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div className="space-y-0.5">
                <Label htmlFor="isActive">Active Status</Label>
                <p className="text-xs text-muted-foreground">
                  Inactive groups will not be used for routing
                </p>
              </div>
              <Switch
                id="isActive"
                checked={formData.isActive ?? true}
                onCheckedChange={(checked) =>
                  setFormData({ ...formData, isActive: checked })
                }
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={submitting || !formData.modelName.trim()}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {submitText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// Default form data
export const defaultModelGroupFormData: ModelGroupFormData = {
  modelName: "",
  modelType: "text",
  description: "",
  enableFailover: true,
  maxFailoverAttempts: 3,
  failoverDelayMs: 500,
}
