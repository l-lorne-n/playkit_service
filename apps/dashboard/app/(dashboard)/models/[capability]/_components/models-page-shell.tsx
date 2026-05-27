"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@playkit/ui"
import { Boxes, FlaskConical } from "lucide-react"
import { ModelBrowser } from "./model-browser"
import { PlaygroundTab } from "./playground-tab"
import { SDKProvider } from "./sdk-provider"
import {
  CAPABILITY_LABELS,
  type ModelCapability,
  type ModelRow,
  type StudioBootstrap,
} from "../_types"

interface Props {
  bootstrap: StudioBootstrap
  capability: ModelCapability
  initialTab: "models" | "playground"
  hasChannel: boolean
  /** SDK config — only used if/when the user opens the Playground tab. */
  sdkBaseURL: string
  sdkToken: string | null
  sdkGameId: string | null
}

/**
 * Two-tab Models page shell (Portal-style `AIModelsSection`, but scoped to one
 * capability):
 *
 *   Models tab    — browse the catalog for {capability}. No SDK needed.
 *   Playground tab — exercise a selected model with the JS SDK. Requires a
 *                    selected channel; renders an empty state otherwise.
 *
 * `?tab=models|playground` is URL-synced so tabs survive refresh / sharing.
 * Selected model is per-capability and persisted in `?model=`.
 */
export function ModelsPageShell({
  bootstrap,
  capability,
  initialTab,
  hasChannel,
  sdkBaseURL,
  sdkToken,
  sdkGameId,
}: Props) {
  const router = useRouter()
  const pathname = usePathname() ?? `/models/${capability}`
  const searchParams = useSearchParams()
  const t = useTranslations("dashboard.shell")

  const [tab, setTab] = React.useState<"models" | "playground">(initialTab)

  // Once the user opens Playground, keep SDKProvider mounted so flipping back
  // to Models and over again doesn't re-init the SDK (which would re-trigger
  // the "Connecting to PlayKit API…" placeholder every time).
  const [playgroundOpened, setPlaygroundOpened] = React.useState(
    initialTab === "playground",
  )
  React.useEffect(() => {
    if (tab === "playground") setPlaygroundOpened(true)
  }, [tab])

  const sdkReady = Boolean(sdkToken && sdkGameId)

  const visibleModels = React.useMemo(
    () => bootstrap.models.filter((m) => m.modelType === capability),
    [bootstrap.models, capability],
  )

  // Initial model selection: prefer ?model= if it exists & matches capability,
  // else first model in the filtered list.
  const [selectedModel, setSelectedModel] = React.useState<string | null>(
    () => {
      const wanted = bootstrap.initialModel
      if (wanted && visibleModels.some((m) => m.modelName === wanted)) {
        return wanted
      }
      return visibleModels[0]?.modelName ?? null
    },
  )

  const [favorites, setFavorites] = React.useState<Set<string>>(
    () => new Set(bootstrap.favorites),
  )
  const [search, setSearch] = React.useState("")

  const handleToggleFavorite = React.useCallback((modelName: string) => {
    setFavorites((prev) => {
      const next = new Set(prev)
      if (next.has(modelName)) next.delete(modelName)
      else next.add(modelName)
      return next
    })
  }, [])

  // Keep URL in sync with tab + selected model. Skip write when nothing changed.
  React.useEffect(() => {
    const next = new URLSearchParams(searchParams?.toString() ?? "")
    let dirty = false
    if ((next.get("tab") ?? "models") !== tab) {
      next.set("tab", tab)
      dirty = true
    }
    const curModel = next.get("model")
    if (selectedModel) {
      if (curModel !== selectedModel) {
        next.set("model", selectedModel)
        dirty = true
      }
    } else if (curModel) {
      next.delete("model")
      dirty = true
    }
    if (dirty) {
      router.replace(`${pathname}?${next.toString()}`, { scroll: false })
    }
  }, [tab, selectedModel, pathname, router, searchParams])

  const onPickFromBrowser = React.useCallback((m: ModelRow) => {
    setSelectedModel(m.modelName)
    // Switch to playground when a model is picked (Portal-style "Test" CTA).
    setTab("playground")
  }, [])

  const selectedRow: ModelRow | null = React.useMemo(() => {
    if (!selectedModel) return null
    return visibleModels.find((m) => m.modelName === selectedModel) ?? null
  }, [visibleModels, selectedModel])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <div>
          <h1 className="text-xl font-semibold">{CAPABILITY_LABELS[capability]}</h1>
          <p className="text-[12px] text-muted-foreground">
            {t("models.subtitle", { count: visibleModels.length })}
          </p>
        </div>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as "models" | "playground")}>
        <TabsList>
          <TabsTrigger value="models" className="gap-1.5">
            <Boxes className="h-3.5 w-3.5" />
            {t("models.tab.models")}
          </TabsTrigger>
          <TabsTrigger value="playground" className="gap-1.5">
            <FlaskConical className="h-3.5 w-3.5" />
            {t("models.tab.playground")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="models" className="mt-3">
          <div className="rounded-lg border bg-card">
            <ModelBrowser
              models={visibleModels}
              capability={capability}
              selectedModel={selectedModel}
              search={search}
              onSearch={setSearch}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              platformDefaults={bootstrap.platformDefaults}
              onSelect={onPickFromBrowser}
            />
          </div>
        </TabsContent>

        <TabsContent value="playground" className="mt-3">
          <div className="rounded-lg border bg-card">
            {playgroundOpened ? (
              sdkReady && sdkToken && sdkGameId ? (
                <SDKProvider
                  gameId={sdkGameId}
                  token={sdkToken}
                  baseURL={sdkBaseURL}
                >
                  <PlaygroundTab
                    capability={capability}
                    model={selectedRow}
                    hasChannel={hasChannel}
                    gameId={bootstrap.currentChannelId || null}
                  />
                </SDKProvider>
              ) : (
                <PlaygroundTab
                  capability={capability}
                  model={selectedRow}
                  hasChannel={hasChannel}
                  gameId={bootstrap.currentChannelId || null}
                />
              )
            ) : null}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
