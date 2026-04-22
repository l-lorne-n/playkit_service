"use client"

import { useEffect, useState, useMemo } from "react"
import { useTranslations } from "next-intl"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2 } from "lucide-react"

interface GatewayModel {
  id: string
  name: string
  description: string | null
  modelType: string
}

interface ModelsResponse {
  textModels: GatewayModel[]
  imageModels: GatewayModel[]
  otherModels: GatewayModel[]
}

// Singleton cache so all model selectors share one fetch
let modelsCache: ModelsResponse | null = null
let modelsFetchPromise: Promise<ModelsResponse> | null = null

async function fetchModelsOnce(): Promise<ModelsResponse> {
  if (modelsCache) return modelsCache
  if (modelsFetchPromise) return modelsFetchPromise
  modelsFetchPromise = fetch("/api/gateway-models")
    .then(async (res) => {
      if (!res.ok) throw new Error("Failed to fetch models")
      const data = await res.json()
      modelsCache = data
      return data
    })
    .catch((err) => {
      modelsFetchPromise = null
      throw err
    })
  return modelsFetchPromise
}

type ModelType = "text" | "image" | "3d" | "transcribe"

interface ModelSelectorProps {
  value: string
  onChange: (modelId: string) => void
  /** Which AI capability — filters the model list */
  modelType: ModelType
}

export function ModelSelector({ value, onChange, modelType }: ModelSelectorProps) {
  const t = useTranslations("dashboard.workflowEditor")
  const [models, setModels] = useState<ModelsResponse | null>(modelsCache)
  const [loading, setLoading] = useState(!modelsCache)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (modelsCache) {
      setModels(modelsCache)
      setLoading(false)
      return
    }
    let cancelled = false
    fetchModelsOnce()
      .then((data) => { if (!cancelled) { setModels(data); setLoading(false) } })
      .catch(() => { if (!cancelled) { setError(true); setLoading(false) } })
    return () => { cancelled = true }
  }, [])

  const filteredModels = useMemo(() => {
    if (!models) return []
    switch (modelType) {
      case "text":
        return models.textModels ?? []
      case "image":
        return models.imageModels ?? []
      case "3d":
      case "transcribe":
        return models.otherModels?.filter(m =>
          m.modelType === modelType || m.modelType === "other"
        ) ?? []
      default:
        return [...(models.textModels ?? []), ...(models.imageModels ?? []), ...(models.otherModels ?? [])]
    }
  }, [models, modelType])

  if (loading) {
    return (
      <div className="flex items-center gap-2 h-8 px-3 border rounded-md text-sm text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" />
        {t('loadingModels')}
      </div>
    )
  }

  if (error || filteredModels.length === 0) {
    // Fallback: show text input when models can't be loaded or list is empty
    return (
      <input
        type="text"
        className="flex h-8 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t('enterModelName')}
      />
    )
  }

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-8 text-sm">
        <SelectValue placeholder={t('selectModel')} />
      </SelectTrigger>
      <SelectContent>
        {filteredModels.map((m) => (
          <SelectItem key={m.id} value={m.id}>
            <span className="truncate">{m.name}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
