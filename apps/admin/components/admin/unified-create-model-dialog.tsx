"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@playkit/ui"
import { Input } from "@playkit/ui"
import { Label } from "@playkit/ui"
import { Badge } from "@playkit/ui"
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
import { Loader2, Check, ChevronsUpDown, MessageSquare, Image, Mic, Box, ArrowLeft, ArrowRight } from "lucide-react"
import { toast } from "sonner"
import { PREDEFINED_PROVIDERS } from "@/lib/provider-definitions"
import { I18nInput } from "@playkit/ui"
import { type I18nValue } from "@/lib/i18n-utils"
import { IconSelector } from "@/components/shared/icon-selector"

// models.dev lookup result
interface ModelsDevLookup {
  found: boolean
  model: {
    id: string
    name: string
    family: string
    providerId: string
    providerName: string
    inputCostPerMtok: number
    outputCostPerMtok: number
    contextWindow: number | null
    maxOutputTokens: number | null
    modalities: { input: string[]; output: string[] }
    supportsReasoning: boolean
    supportsToolCall: boolean
    supportsStructuredOutput: boolean
  } | null
  matches: Array<{ id: string; name: string; providerId: string; providerName: string }>
}

// Format key description with expiry status
function formatKeyDescription(key: any) {
  const getExpiryStatus = () => {
    if (!key.expires_at) return { status: "valid" }
    const expiryDate = new Date(key.expires_at)
    const now = new Date()
    const daysRemaining = Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    if (daysRemaining <= 0) return { status: "expired", message: "Expired" }
    if (daysRemaining <= 15) return { status: "warning", message: `${daysRemaining} days left` }
    return { status: "valid", message: `${daysRemaining} days left` }
  }
  const expiryStatus = getExpiryStatus()
  let description = key.description || key.key_name
  if (expiryStatus.message) {
    description += ` (${expiryStatus.message})`
  }
  return { description, status: expiryStatus.status }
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

interface UnifiedCreateModelDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export function UnifiedCreateModelDialog({
  open,
  onOpenChange,
  onSuccess,
}: UnifiedCreateModelDialogProps) {
  const [step, setStep] = useState<1 | 2>(1)

  // Step 1: Model info
  const [modelName, setModelName] = useState("")
  const [modelType, setModelType] = useState<"text" | "image" | "transcription" | "3d">("text")
  const [description, setDescription] = useState<I18nValue | string>({})
  const [icon, setIcon] = useState<string | null>(null)
  const [series, setSeries] = useState("")

  // models.dev auto-fill
  const [lookupResult, setLookupResult] = useState<ModelsDevLookup | null>(null)
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupTimer, setLookupTimer] = useState<NodeJS.Timeout | null>(null)

  // Auto-filled fields (editable)
  const [inputCost, setInputCost] = useState(0.002)
  const [outputCost, setOutputCost] = useState(0.01)
  const [contextWindow, setContextWindow] = useState<number | undefined>(undefined)
  const [maxOutputTokens, setMaxOutputTokens] = useState<number | undefined>(undefined)
  const [supportsReasoning, setSupportsReasoning] = useState(false)
  const [supportsToolCall, setSupportsToolCall] = useState(false)
  const [supportsStructuredOutput, setSupportsStructuredOutput] = useState(false)
  const [supportsImageInput, setSupportsImageInput] = useState(false)

  // Step 2: Provider config
  const [provider, setProvider] = useState("openai")
  const [correspondingModelName, setCorrespondingModelName] = useState("")
  const [baseUrl, setBaseUrl] = useState("")
  const [keyType, setKeyType] = useState<"direct" | "reference">("reference")
  const [apiKey, setApiKey] = useState("")
  const [keyReference, setKeyReference] = useState("")
  const [billingMode, setBillingMode] = useState<"token" | "call" | "hybrid">("token")
  const [billingEnabled, setBillingEnabled] = useState(true)
  const [usdCostPerCall, setUsdCostPerCall] = useState(0.01)
  const [weight, setWeight] = useState(100)

  // Vault keys
  const [availableVaultKeys, setAvailableVaultKeys] = useState<any[]>([])
  const [vaultKeysLoading, setVaultKeysLoading] = useState(false)

  // Series combobox
  const [availableSeries, setAvailableSeries] = useState<string[]>([])
  const [seriesComboOpen, setSeriesComboOpen] = useState(false)

  const [submitting, setSubmitting] = useState(false)

  // Reset all state when dialog opens/closes
  useEffect(() => {
    if (open) {
      setStep(1)
      setModelName("")
      setModelType("text")
      setDescription({})
      setIcon(null)
      setSeries("")
      setLookupResult(null)
      setInputCost(0.002)
      setOutputCost(0.01)
      setContextWindow(undefined)
      setMaxOutputTokens(undefined)
      setSupportsReasoning(false)
      setSupportsToolCall(false)
      setSupportsStructuredOutput(false)
      setSupportsImageInput(false)
      setProvider("openai")
      setCorrespondingModelName("")
      setBaseUrl("")
      setKeyType("reference")
      setApiKey("")
      setKeyReference("")
      setBillingMode("token")
      setBillingEnabled(true)
      setUsdCostPerCall(0.01)
      setWeight(100)
    }
  }, [open])

  // Fetch available series
  useEffect(() => {
    if (!open) return
    const fetchSeries = async () => {
      try {
        const res = await fetch("/api/admin/platform-models")
        if (res.ok) {
          const templates = await res.json()
          const s = new Set<string>()
          templates.forEach((t: any) => { if (t.series) s.add(t.series) })
          setAvailableSeries(Array.from(s).sort())
        }
      } catch {}
    }
    fetchSeries()
  }, [open])

  // models.dev auto-lookup with debounce
  const doLookup = useCallback(async (name: string) => {
    if (!name || name.length < 2) {
      setLookupResult(null)
      return
    }
    setLookupLoading(true)
    try {
      const params = new URLSearchParams({ model: name })
      if (provider) params.set("provider", provider)
      const res = await fetch(`/api/admin/models-dev/lookup?${params}`)
      if (res.ok) {
        const data = await res.json() as ModelsDevLookup
        setLookupResult(data)
        if (data.found && data.model) {
          // Auto-fill fields
          setInputCost(data.model.inputCostPerMtok)
          setOutputCost(data.model.outputCostPerMtok)
          if (data.model.contextWindow) setContextWindow(data.model.contextWindow)
          if (data.model.maxOutputTokens) setMaxOutputTokens(data.model.maxOutputTokens)
          setSupportsReasoning(data.model.supportsReasoning)
          setSupportsToolCall(data.model.supportsToolCall)
          setSupportsStructuredOutput(data.model.supportsStructuredOutput)
          setSupportsImageInput(data.model.modalities.input.includes("image"))
          setSeries(data.model.family || name.split("-")[0])
          setCorrespondingModelName(data.model.id)
          // Infer model type from modalities
          if (data.model.modalities.output.includes("image")) {
            setModelType("image")
          }
        }
      }
    } catch {} finally {
      setLookupLoading(false)
    }
  }, [provider])

  const handleModelNameChange = (value: string) => {
    setModelName(value)
    setCorrespondingModelName(value) // Default corresponding name to model name
    if (lookupTimer) clearTimeout(lookupTimer)
    const timer = setTimeout(() => doLookup(value), 500)
    setLookupTimer(timer)
  }

  // Fetch vault keys when provider changes
  useEffect(() => {
    if (step !== 2 || keyType !== "reference" || !provider) return
    const fetchKeys = async () => {
      setVaultKeysLoading(true)
      try {
        const res = await fetch(`/api/admin/key-vault?provider=${provider}`)
        if (res.ok) setAvailableVaultKeys(await res.json())
      } catch {} finally {
        setVaultKeysLoading(false)
      }
    }
    fetchKeys()
  }, [provider, keyType, step])

  const handleProviderChange = (p: string) => {
    const config = PREDEFINED_PROVIDERS[p as keyof typeof PREDEFINED_PROVIDERS]
    setProvider(p)
    setBaseUrl(config?.native ? "" : (config?.baseUrl || ""))
    setKeyReference("")
  }

  const handleSubmit = async () => {
    // Validate
    if (!modelName.trim()) { toast.error("Model name is required"); return }
    if (keyType === "reference" && !keyReference) { toast.error("Key reference is required"); return }
    if (keyType === "direct" && !apiKey) { toast.error("API key is required"); return }
    if (!correspondingModelName.trim()) { toast.error("Corresponding model name is required"); return }

    setSubmitting(true)
    try {
      // Step 1: Create model group
      const groupRes = await fetch("/api/admin/model-groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelName,
          modelType,
          description: description || null,
          enableFailover: true,
          maxFailoverAttempts: 3,
          failoverDelayMs: 500,
          icon,
          supportsImageInput,
        }),
      })

      if (!groupRes.ok) {
        const err = await groupRes.json()
        throw new Error(err.error || "Failed to create model group")
      }

      const group = await groupRes.json()
      const groupId = group.id

      // Step 2: Create provider template
      const providerConfig = PREDEFINED_PROVIDERS[provider as keyof typeof PREDEFINED_PROVIDERS]
      const templateRes = await fetch("/api/admin/platform-models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelName,
          correspondingModelName,
          provider,
          baseUrl: baseUrl || providerConfig?.baseUrl || "",
          keyType,
          apiKey: keyType === "direct" ? apiKey : undefined,
          keyReference: keyType === "reference" ? keyReference : undefined,
          billingMode,
          billingEnabled,
          usdCostPerCall: billingMode !== "token" ? usdCostPerCall : 0,
          inputCostUsdPerMtok: inputCost,
          outputCostUsdPerMtok: outputCost,
          modelType,
          series: series || modelName,
          groupId,
          weight,
          supportsImageInput,
          contextWindow: contextWindow || null,
          maxOutputTokens: maxOutputTokens || null,
          supportsReasoning,
          supportsToolCall,
          supportsStructuredOutput,
        }),
      })

      if (!templateRes.ok) {
        const err = await templateRes.json()
        throw new Error(err.error || "Failed to create provider template")
      }

      toast.success(`Model "${modelName}" created with ${providerConfig?.name || provider} provider`)
      onOpenChange(false)
      onSuccess()
    } catch (error) {
      console.error("Failed to create model:", error)
      toast.error(error instanceof Error ? error.message : "Failed to create model")
    } finally {
      setSubmitting(false)
    }
  }

  const availableProviders = Object.entries(PREDEFINED_PROVIDERS)
    .filter(([_, config]) =>
      (config.supportedModelTypes as readonly string[])?.includes(modelType)
    )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create Model</DialogTitle>
          <DialogDescription>
            Step {step} of 2: {step === 1 ? "Model Information" : "Provider Configuration"}
          </DialogDescription>
        </DialogHeader>

        {step === 1 ? (
          <div className="space-y-4">
            {/* Model Name with auto-lookup */}
            <div className="space-y-2">
              <Label htmlFor="modelName">Model Name *</Label>
              <div className="relative">
                <Input
                  id="modelName"
                  value={modelName}
                  onChange={(e) => handleModelNameChange(e.target.value)}
                  placeholder="e.g., gpt-4o, claude-3.5-sonnet"
                />
                {lookupLoading && (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
                )}
              </div>
              {lookupResult?.found && lookupResult.model && (
                <div className="text-xs text-emerald-600 flex items-center gap-1">
                  <Check className="h-3 w-3" />
                  Found on models.dev ({lookupResult.model.providerName})
                </div>
              )}
              {lookupResult && !lookupResult.found && modelName.length >= 2 && (
                <p className="text-xs text-muted-foreground">Not found on models.dev - fill manually</p>
              )}
            </div>

            {/* Model Type */}
            <div className="space-y-2">
              <Label>Model Type *</Label>
              <Select value={modelType} onValueChange={(v: any) => setModelType(v)}>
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

            {/* Auto-filled spec info */}
            <div className="space-y-3 p-4 border rounded-lg bg-muted/30">
              <Label className="text-sm font-medium">
                Model Specs {lookupResult?.found && <Badge variant="secondary" className="ml-2 text-[10px]">auto-filled</Badge>}
              </Label>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Input ($/1M tokens)</Label>
                  <Input type="number" step="0.0001" value={inputCost} onChange={(e) => setInputCost(parseFloat(e.target.value) || 0)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Output ($/1M tokens)</Label>
                  <Input type="number" step="0.0001" value={outputCost} onChange={(e) => setOutputCost(parseFloat(e.target.value) || 0)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Context Window</Label>
                  <Input type="number" value={contextWindow ?? ""} onChange={(e) => setContextWindow(e.target.value ? parseInt(e.target.value) : undefined)} placeholder="e.g., 128000" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Max Output Tokens</Label>
                  <Input type="number" value={maxOutputTokens ?? ""} onChange={(e) => setMaxOutputTokens(e.target.value ? parseInt(e.target.value) : undefined)} placeholder="e.g., 16384" />
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <label className="flex items-center gap-1.5 text-xs">
                  <Checkbox checked={supportsReasoning} onCheckedChange={(c) => setSupportsReasoning(!!c)} />
                  Reasoning
                </label>
                <label className="flex items-center gap-1.5 text-xs">
                  <Checkbox checked={supportsToolCall} onCheckedChange={(c) => setSupportsToolCall(!!c)} />
                  Tool Call
                </label>
                <label className="flex items-center gap-1.5 text-xs">
                  <Checkbox checked={supportsStructuredOutput} onCheckedChange={(c) => setSupportsStructuredOutput(!!c)} />
                  Structured Output
                </label>
                <label className="flex items-center gap-1.5 text-xs">
                  <Checkbox checked={supportsImageInput} onCheckedChange={(c) => setSupportsImageInput(!!c)} />
                  Image Input
                </label>
              </div>
            </div>

            {/* Series */}
            <div className="space-y-2">
              <Label>Series</Label>
              <Popover open={seriesComboOpen} onOpenChange={setSeriesComboOpen}>
                <PopoverTrigger asChild>
                  <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
                    {series || "Select or type series..."}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search or type..." onValueChange={(v) => {
                      if (v && !availableSeries.includes(v)) setSeries(v)
                    }} />
                    <CommandList>
                      <CommandEmpty><div className="px-2 py-1.5 text-sm">Press enter to use typed value</div></CommandEmpty>
                      <CommandGroup>
                        {availableSeries.map((s) => (
                          <CommandItem key={s} value={s} onSelect={() => { setSeries(s); setSeriesComboOpen(false) }}>
                            <Check className={`mr-2 h-4 w-4 ${series === s ? "opacity-100" : "opacity-0"}`} />
                            {s}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            {/* Description */}
            <I18nInput label="Description" id="description" value={description} onChange={setDescription} multiline rows={2} />

            {/* Icon */}
            <IconSelector value={icon} onChange={setIcon} />
          </div>
        ) : (
          /* Step 2: Provider Configuration */
          <div className="space-y-4">
            {/* Provider Selection */}
            <div className="space-y-2">
              <Label>Provider *</Label>
              <Select value={provider} onValueChange={handleProviderChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {availableProviders.map(([key, config]) => (
                    <SelectItem key={key} value={key}>{config.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Corresponding Model Name */}
            <div className="space-y-2">
              <Label>Corresponding Model Name *</Label>
              <Input
                value={correspondingModelName}
                onChange={(e) => setCorrespondingModelName(e.target.value)}
                placeholder="e.g., gpt-4o-2024-08-06"
              />
              <p className="text-xs text-muted-foreground">The actual model identifier at the provider</p>
            </div>

            {/* Base URL */}
            {!PREDEFINED_PROVIDERS[provider as keyof typeof PREDEFINED_PROVIDERS]?.native && (
              <div className="space-y-2">
                <Label>Base URL</Label>
                <Input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.example.com/v1"
                />
              </div>
            )}

            {/* API Key Configuration */}
            <div className="space-y-3 p-4 border rounded-lg">
              <Label className="text-sm font-medium">API Key *</Label>
              <Select value={keyType} onValueChange={(v: any) => setKeyType(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="reference">Key Vault Reference</SelectItem>
                  <SelectItem value="direct">Direct API Key</SelectItem>
                </SelectContent>
              </Select>

              {keyType === "reference" ? (
                <Select value={keyReference || undefined} onValueChange={setKeyReference}>
                  <SelectTrigger>
                    <SelectValue placeholder={vaultKeysLoading ? "Loading..." : "Select key"} />
                  </SelectTrigger>
                  <SelectContent>
                    {vaultKeysLoading ? (
                      <div className="flex items-center justify-center p-2 text-sm text-muted-foreground">
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />Loading...
                      </div>
                    ) : availableVaultKeys.length === 0 ? (
                      <div className="p-2 text-center text-sm text-muted-foreground">No keys for this provider</div>
                    ) : (
                      availableVaultKeys.filter((k) => k.is_active).map((key) => {
                        const info = formatKeyDescription(key)
                        return (
                          <SelectItem key={key.id} value={`${key.provider}:${key.key_name}`}
                            className={info.status === "expired" ? "text-red-500" : info.status === "warning" ? "text-amber-600" : ""}>
                            <div className="flex flex-col">
                              <span className="font-medium">{key.key_name}</span>
                              <span className="text-xs text-muted-foreground">{info.description}</span>
                            </div>
                          </SelectItem>
                        )
                      })
                    )}
                  </SelectContent>
                </Select>
              ) : (
                <Input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="sk-..." />
              )}
            </div>

            {/* Billing */}
            <div className="space-y-3 p-4 border rounded-lg">
              <Label className="text-sm font-medium">Billing</Label>
              <Select value={billingMode} onValueChange={(v: any) => setBillingMode(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="token">Token-based</SelectItem>
                  <SelectItem value="call">Per-call</SelectItem>
                  <SelectItem value="hybrid">Hybrid</SelectItem>
                </SelectContent>
              </Select>

              {(billingMode === "call" || billingMode === "hybrid") && (
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Cost per Call ($)</Label>
                  <Input type="number" step="0.001" value={usdCostPerCall} onChange={(e) => setUsdCostPerCall(parseFloat(e.target.value) || 0)} />
                </div>
              )}

              <div className="flex items-center space-x-2 pt-1">
                <Checkbox id="billingEnabled" checked={billingEnabled} onCheckedChange={(c) => setBillingEnabled(!!c)} />
                <Label htmlFor="billingEnabled" className="text-sm">Enable billing</Label>
              </div>
            </div>

            {/* Weight */}
            <div className="space-y-2 p-4 border rounded-lg">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium">Weight</Label>
                <span className="text-sm font-mono bg-muted px-2 py-1 rounded">{weight}</span>
              </div>
              <Slider value={[weight]} onValueChange={([v]) => setWeight(v)} min={0} max={100} step={5} />
              <p className="text-xs text-muted-foreground">Traffic distribution weight. Set to 0 for failover-only.</p>
            </div>
          </div>
        )}

        <DialogFooter className="flex justify-between">
          {step === 2 ? (
            <>
              <Button variant="outline" onClick={() => setStep(1)}>
                <ArrowLeft className="mr-2 h-4 w-4" />Back
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                <Button onClick={handleSubmit} disabled={submitting}>
                  {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Create Model
                </Button>
              </div>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button onClick={() => setStep(2)} disabled={!modelName.trim()}>
                Next<ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
