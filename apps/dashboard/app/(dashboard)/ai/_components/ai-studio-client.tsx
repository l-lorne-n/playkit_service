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
  type ModelCapability,
  type ModelRow,
  type StudioBootstrap,
  type Workspace,
} from "../_types"

interface Props {
  bootstrap: StudioBootstrap
}

export function AiStudioClient({ bootstrap }: Props) {
  const t = useTranslations("dashboard.aiStudio")
  const router = useRouter()
  const searchParams = useSearchParams()
  const isMobile = useIsMobile()

  const initialModel =
    bootstrap.models.find((m) => m.modelName === bootstrap.initialModel) ??
    bootstrap.models[0] ??
    null

  const [selected, setSelected] = React.useState<ModelRow | null>(initialModel)
  const [workspace, setWorkspace] = React.useState<Workspace>(
    bootstrap.initialCompare ? "compare" : "single",
  )
  const [capabilityFilter, setCapabilityFilter] = React.useState<ModelCapability[]>([])
  const [search, setSearch] = React.useState("")
  const [favorites, setFavorites] = React.useState<Set<string>>(
    () => new Set(bootstrap.favorites),
  )

  // Derived capability from the selected model.
  const capability: ModelCapability = selected?.modelType ?? "text"

  const [temperature, setTemperature] = React.useState(0.7)
  const [maxTokens, setMaxTokens] = React.useState(2048)
  const [stream, setStream] = React.useState(true)
  const [systemPrompt, setSystemPrompt] = React.useState("")
  const [inputTokens, setInputTokens] = React.useState(0)
  const [outputTokens, setOutputTokens] = React.useState(0)

  const chatInputRef = React.useRef<HTMLTextAreaElement>(null)
  const searchInputRef = React.useRef<HTMLInputElement>(null)

  // Register models + compare toggle into the global Cmd+K palette.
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
    items.push({
      id: "toggle-compare",
      label: t("palette.toggleCompare"),
      hint: t("palette.modeHint"),
      group: t("palette.modesGroup"),
      onSelect: () => setWorkspace((prev) => (prev === "compare" ? "single" : "compare")),
    })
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
    (opts: { model?: string | null; compare?: boolean; channel?: string | null }) => {
      const params = new URLSearchParams(searchParams?.toString() ?? "")
      if (opts.model !== undefined) {
        if (opts.model) params.set("model", opts.model)
        else params.delete("model")
      }
      if (opts.compare !== undefined) {
        if (opts.compare) params.set("compare", "1")
        else params.delete("compare")
      }
      // Clean up legacy mode param
      params.delete("mode")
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
    // Capability auto-derives; workspace stays as-is.
    syncUrl({ model: model.modelName })
    setInputTokens(0)
    setOutputTokens(0)
  }

  // Sync workspace to URL when it changes (skip initial mount).
  const isFirstWorkspaceRender = React.useRef(true)
  React.useEffect(() => {
    if (isFirstWorkspaceRender.current) {
      isFirstWorkspaceRender.current = false
      return
    }
    syncUrl({ compare: workspace === "compare" })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace])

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
      onSelect={handleSelect}
      onCapabilityToggle={toggleCapability}
      onSearch={setSearch}
      searchInputRef={searchInputRef}
    />
  )

  const playground = (
    <Playground
      capability={capability}
      workspace={workspace}
      primaryModel={selected}
      allModels={bootstrap.models}
      temperature={temperature}
      maxTokens={maxTokens}
      systemPrompt={systemPrompt}
      onTokensUsed={handleTokensUsed}
      chatInputRef={chatInputRef}
      onWorkspaceChange={setWorkspace}
    />
  )

  const params = (
    <ParametersPanel
      model={selected}
      capability={capability}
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
    />
  )

  // Update favorites in sync with server (re-read from bootstrap after revalidate).
  React.useEffect(() => {
    setFavorites(new Set(bootstrap.favorites))
  }, [bootstrap.favorites])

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
          <Button
            variant={workspace === "compare" ? "default" : "outline"}
            size="sm"
            className="h-7 gap-1 text-[11px]"
            onClick={() => setWorkspace((prev) => (prev === "compare" ? "single" : "compare"))}
          >
            <Layers className="h-3 w-3" />
          </Button>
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
          playground
        ) : (
          <ResizablePanelGroup key={workspace} direction="horizontal" className="flex-1">
            <ResizablePanel defaultSize={18} minSize={12} maxSize={30}>
              {browser}
            </ResizablePanel>
            <ResizableHandle withHandle />
            {workspace === "compare" ? (
              <ResizablePanel defaultSize={82} minSize={50}>
                {playground}
              </ResizablePanel>
            ) : (
              <>
                <ResizablePanel defaultSize={58} minSize={30}>
                  {playground}
                </ResizablePanel>
                <ResizableHandle withHandle />
                <ResizablePanel defaultSize={24} minSize={18} maxSize={40}>
                  {params}
                </ResizablePanel>
              </>
            )}
          </ResizablePanelGroup>
        )}
      </div>
    </div>
  )
}
