"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  Layers,
  Menu,
  Settings2,
} from "lucide-react"
import {
  Button,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  useIsMobile,
} from "@playkit/ui"
import { ModelBrowser } from "./model-browser"
import { ParametersPanel } from "./parameters-panel"
import { Playground } from "./playground"
import {
  useCommandPaletteExtras,
  type PaletteItem,
} from "@/components/dashboard-shell/command-palette"
import {
  MAX_COMPARE_MODELS,
  type ModelCapability,
  type ModelRow,
  type MyDefaultMap,
  type StudioBootstrap,
  type AiStudioMode,
} from "../_types"

interface Props {
  bootstrap: StudioBootstrap
}

const MODE_CAPABILITY: Record<AiStudioMode, ModelCapability> = {
  chat: "text",
  image: "image",
  voice: "voice",
  "3d": "3d",
  compare: "text",
}

export function AiStudioClient({ bootstrap }: Props) {
  const t = useTranslations("dashboard.aiStudio")
  const router = useRouter()
  const searchParams = useSearchParams()
  const isMobile = useIsMobile()

  const initialModel =
    bootstrap.models.find((m) => m.modelName === bootstrap.initialModel) ??
    bootstrap.models.find((m) => m.modelType === MODE_CAPABILITY[bootstrap.initialMode]) ??
    bootstrap.models[0] ??
    null

  const [mode, setMode] = React.useState<AiStudioMode>(bootstrap.initialMode)
  const [selected, setSelected] = React.useState<ModelRow | null>(initialModel)
  const [capabilityFilter, setCapabilityFilter] = React.useState<ModelCapability[]>([])
  const [search, setSearch] = React.useState("")
  const [favorites, setFavorites] = React.useState<Set<string>>(
    () => new Set(bootstrap.favorites),
  )
  const [myDefaults, setMyDefaults] = React.useState<MyDefaultMap>(bootstrap.myDefaults)

  const [temperature, setTemperature] = React.useState(0.7)
  const [maxTokens, setMaxTokens] = React.useState(2048)
  const [stream, setStream] = React.useState(true)
  const [systemPrompt, setSystemPrompt] = React.useState("")
  const [inputTokens, setInputTokens] = React.useState(0)
  const [outputTokens, setOutputTokens] = React.useState(0)
  const [sampleUserMessage, setSampleUserMessage] = React.useState("Hello")

  const chatInputRef = React.useRef<HTMLTextAreaElement>(null)
  const searchInputRef = React.useRef<HTMLInputElement>(null)

  // Register models + mode switches into the global Cmd+K palette.
  const tModeRaw = useTranslations("dashboard.aiStudio.mode")
  const paletteItems = React.useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = []
    for (const m of bootstrap.models) {
      items.push({
        id: `model:${m.id}`,
        label: m.modelName,
        hint: m.modelType,
        group: t("palette.modelsGroup"),
        onSelect: () => handleSelect(m),
      })
    }
    const modes: AiStudioMode[] = ["chat", "image", "voice", "3d", "compare"]
    for (const mm of modes) {
      const key = mm === "3d" ? "threeD" : mm
      items.push({
        id: `mode:${mm}`,
        label: tModeRaw(key),
        hint: t("palette.modeHint"),
        group: t("palette.modesGroup"),
        onSelect: () => handleModeChange(mm),
      })
    }
    return items
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootstrap.models])
  useCommandPaletteExtras("ai-studio", paletteItems)

  // Keyboard shortcuts: `/` focus search, `Esc` clear selection mobile.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // Deep-link: sync state back to URL.
  const syncUrl = React.useCallback(
    (opts: { model?: string | null; mode?: AiStudioMode; channel?: string | null }) => {
      const params = new URLSearchParams(searchParams?.toString() ?? "")
      if (opts.model !== undefined) {
        if (opts.model) params.set("model", opts.model)
        else params.delete("model")
      }
      if (opts.mode !== undefined) params.set("mode", opts.mode)
      if (opts.channel !== undefined) {
        if (opts.channel) params.set("channel", opts.channel)
        else params.delete("channel")
      }
      router.replace(`/ai?${params.toString()}`, { scroll: false })
    },
    [router, searchParams],
  )

  const handleSelect = (model: ModelRow) => {
    setSelected(model)
    // Jump into the matching mode automatically (chat if text).
    if (mode === "compare") {
      // Keep compare mode.
    } else {
      const targetMode: AiStudioMode =
        model.modelType === "image"
          ? "image"
          : model.modelType === "voice"
            ? "voice"
            : model.modelType === "3d"
              ? "3d"
              : "chat"
      if (targetMode !== mode) setMode(targetMode)
      syncUrl({ model: model.modelName, mode: targetMode })
    }
    setInputTokens(0)
    setOutputTokens(0)
  }

  const handleModeChange = (next: AiStudioMode) => {
    setMode(next)
    syncUrl({ mode: next })
  }

  const toggleCapability = (cap: ModelCapability) => {
    setCapabilityFilter((prev) =>
      prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap],
    )
  }

  const handleTokensUsed = (i: number, o: number) => {
    setInputTokens((prev) => prev + i)
    setOutputTokens((prev) => prev + o)
  }

  const browser = (
    <ModelBrowser
      models={bootstrap.models}
      selectedModel={selected?.modelName ?? null}
      capabilityFilter={capabilityFilter}
      search={search}
      favorites={favorites}
      platformDefaults={bootstrap.platformDefaults}
      myDefaults={myDefaults}
      currentChannelId={bootstrap.currentChannelId}
      onSelect={handleSelect}
      onCapabilityToggle={toggleCapability}
      onSearch={setSearch}
      searchInputRef={searchInputRef}
    />
  )

  const params = (
    <ParametersPanel
      model={selected}
      capability={MODE_CAPABILITY[mode]}
      currentChannelId={bootstrap.currentChannelId}
      channels={bootstrap.channels}
      myDefaults={myDefaults}
      onDefaultsChanged={setMyDefaults}
      temperature={temperature}
      onTemperatureChange={setTemperature}
      maxTokens={maxTokens}
      onMaxTokensChange={setMaxTokens}
      stream={stream}
      onStreamChange={setStream}
      systemPrompt={systemPrompt}
      onSystemPromptChange={setSystemPrompt}
      inputTokens={inputTokens}
      outputTokens={outputTokens}
      sampleUserMessage={sampleUserMessage}
    />
  )

  // Update favorites in sync with server (re-read from bootstrap after revalidate).
  // Client-side optimism:
  React.useEffect(() => {
    setFavorites(new Set(bootstrap.favorites))
  }, [bootstrap.favorites])
  React.useEffect(() => {
    setMyDefaults(bootstrap.myDefaults)
  }, [bootstrap.myDefaults])

  // Absorb the parent layout's padding so we get full-bleed three columns.
  return (
    <div className="-m-4 flex h-[calc(100dvh-2.5rem)] flex-col lg:-m-5">
      {isMobile ? (
        <div className="flex h-10 items-center gap-2 border-b px-3">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 gap-1 text-[11px]">
                <Menu className="h-3 w-3" />
                {t("mobile.models")}
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-0">
              <SheetHeader className="px-3 py-2">
                <SheetTitle className="text-[13px]">{t("mobile.models")}</SheetTitle>
              </SheetHeader>
              {browser}
            </SheetContent>
          </Sheet>
          <div className="text-[12px] text-muted-foreground">
            {selected?.modelName ?? t("noModelMobile")}
          </div>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="ml-auto h-7 gap-1 text-[11px]">
                <Settings2 className="h-3 w-3" />
                {t("mobile.params")}
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-80 p-0">
              <SheetHeader className="px-3 py-2">
                <SheetTitle className="text-[13px]">{t("mobile.params")}</SheetTitle>
              </SheetHeader>
              {params}
            </SheetContent>
          </Sheet>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        {isMobile ? (
          <Playground
            mode={mode}
            onModeChange={handleModeChange}
            primaryModel={selected}
            allModels={bootstrap.models}
            temperature={temperature}
            maxTokens={maxTokens}
            systemPrompt={systemPrompt}
            onTokensUsed={handleTokensUsed}
            chatInputRef={chatInputRef}
            onSampleUserMessageChange={setSampleUserMessage}
          />
        ) : (
          <ResizablePanelGroup direction="horizontal" className="flex-1">
            <ResizablePanel defaultSize={18} minSize={12} maxSize={30} className="!overflow-hidden">
              {browser}
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={58} minSize={30}>
              <Playground
                mode={mode}
                onModeChange={handleModeChange}
                primaryModel={selected}
                allModels={bootstrap.models}
                temperature={temperature}
                maxTokens={maxTokens}
                systemPrompt={systemPrompt}
                onTokensUsed={handleTokensUsed}
                chatInputRef={chatInputRef}
                onSampleUserMessageChange={setSampleUserMessage}
              />
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={24} minSize={16} maxSize={40} className="!overflow-hidden">
              {params}
            </ResizablePanel>
          </ResizablePanelGroup>
        )}
      </div>
    </div>
  )
}
