"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@playkit/ui"
import { MessageSquare, Image as ImageIcon, Mic, Box } from "lucide-react"
import { ModelBrowser } from "./model-browser"
import { TextPanel } from "./text-panel"
import { ImagePanel } from "./image-panel"
import { VoicePanel } from "./voice-panel"
import { ThreeDPanel } from "./three-d-panel"
import {
  ALL_CAPABILITIES,
  CAPABILITY_LABELS,
  type ModelCapability,
  type ModelRow,
  type StudioBootstrap,
} from "../_types"

const CAPABILITY_ICONS: Record<ModelCapability, React.ComponentType<{ className?: string }>> = {
  text: MessageSquare,
  image: ImageIcon,
  voice: Mic,
  "3d": Box,
}

interface Props {
  bootstrap: StudioBootstrap
}

/**
 * 4-tab AI Studio shell — Text / Image / Voice / 3D.
 *
 * Each tab owns its own selected model (kept in `selectedByCapability` so
 * switching tabs back and forth doesn't lose your pick). URL params:
 *   ?capability=text|image|voice|3d  — active tab (default 'text')
 *   ?model=<name>                    — currently-selected model in active tab
 *
 * All four panels receive the active token + gameId via <SDKProvider> mounted
 * higher up in page.tsx, so they speak directly to api.playkit.ai/ai/<gameId>/v2/*
 * through the JS SDK (same path real developers use). Catalog DB is the source
 * of truth for which models appear — we filter `bootstrap.models` by `modelType`
 * per tab.
 */
export function AiStudioShell({ bootstrap }: Props) {
  const router = useRouter()
  const pathname = usePathname() ?? "/ai"
  const searchParams = useSearchParams()

  const [capability, setCapability] = React.useState<ModelCapability>(
    bootstrap.initialCapability,
  )

  const initialSelection = React.useMemo<Record<ModelCapability, string | null>>(
    () => {
      const seed: Record<ModelCapability, string | null> = {
        text: null,
        image: null,
        voice: null,
        "3d": null,
      }
      if (bootstrap.initialModel) {
        const match = bootstrap.models.find(
          (m) => m.modelName === bootstrap.initialModel,
        )
        if (match) seed[match.modelType] = match.modelName
      }
      // Pre-pick first model per capability bucket as a sensible default.
      for (const cap of ALL_CAPABILITIES) {
        if (seed[cap]) continue
        const first = bootstrap.models.find((m) => m.modelType === cap)
        if (first) seed[cap] = first.modelName
      }
      return seed
    },
    [bootstrap.models, bootstrap.initialModel],
  )

  const [selectedByCapability, setSelectedByCapability] =
    React.useState<Record<ModelCapability, string | null>>(initialSelection)

  const [favorites, setFavorites] = React.useState<Set<string>>(
    () => new Set(bootstrap.favorites),
  )
  const [search, setSearch] = React.useState("")

  // Keep URL in sync with active tab + selected model. Avoids redirect loops
  // by only writing when something actually changed.
  React.useEffect(() => {
    const next = new URLSearchParams(searchParams?.toString() ?? "")
    const wantCap = capability
    const wantModel = selectedByCapability[capability]
    const curCap = next.get("capability") ?? "text"
    const curModel = next.get("model")
    let dirty = false
    if (curCap !== wantCap) {
      next.set("capability", wantCap)
      dirty = true
    }
    if (wantModel) {
      if (curModel !== wantModel) {
        next.set("model", wantModel)
        dirty = true
      }
    } else if (curModel) {
      next.delete("model")
      dirty = true
    }
    if (dirty) {
      router.replace(`${pathname}?${next.toString()}`, { scroll: false })
    }
  }, [capability, selectedByCapability, pathname, router, searchParams])

  const visibleModels = React.useMemo(
    () => bootstrap.models.filter((m) => m.modelType === capability),
    [bootstrap.models, capability],
  )

  const selectedModel: ModelRow | null = React.useMemo(() => {
    const name = selectedByCapability[capability]
    if (!name) return null
    return bootstrap.models.find((m) => m.modelName === name) ?? null
  }, [bootstrap.models, capability, selectedByCapability])

  const handleSelect = React.useCallback(
    (model: ModelRow) => {
      setSelectedByCapability((prev) => ({
        ...prev,
        [model.modelType]: model.modelName,
      }))
    },
    [],
  )

  const handleToggleFavorite = React.useCallback((modelName: string) => {
    setFavorites((prev) => {
      const next = new Set(prev)
      if (next.has(modelName)) next.delete(modelName)
      else next.add(modelName)
      return next
    })
  }, [])

  return (
    <div className="-m-4 flex h-[calc(100dvh-2.5rem)] flex-col lg:-m-5">
      <Tabs
        value={capability}
        onValueChange={(v) => setCapability(v as ModelCapability)}
        className="flex h-full flex-col"
      >
        <div className="flex h-10 items-center border-b px-3">
          <TabsList className="h-8 bg-transparent p-0">
            {ALL_CAPABILITIES.map((cap) => {
              const Icon = CAPABILITY_ICONS[cap]
              return (
                <TabsTrigger
                  key={cap}
                  value={cap}
                  className="gap-1.5 px-3 text-[12px] data-[state=active]:bg-muted"
                >
                  <Icon className="h-3.5 w-3.5" />
                  {CAPABILITY_LABELS[cap]}
                </TabsTrigger>
              )
            })}
          </TabsList>
        </div>

        <ResizablePanelGroup direction="horizontal" className="flex-1">
          <ResizablePanel defaultSize={20} minSize={14} maxSize={32}>
            <ModelBrowser
              models={visibleModels}
              capability={capability}
              selectedModel={selectedModel?.modelName ?? null}
              search={search}
              onSearch={setSearch}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              platformDefaults={bootstrap.platformDefaults}
              onSelect={handleSelect}
            />
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize={80} minSize={50}>
            <div className="flex h-full min-h-0 flex-col">
              {capability === "text" ? (
                <TextPanel model={selectedModel} />
              ) : capability === "image" ? (
                <ImagePanel model={selectedModel} />
              ) : capability === "voice" ? (
                <VoicePanel model={selectedModel} />
              ) : (
                <ThreeDPanel
                  model={selectedModel}
                  gameId={bootstrap.currentChannelId}
                />
              )}
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </Tabs>
    </div>
  )
}
