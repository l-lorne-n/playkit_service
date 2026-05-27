"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ModelBrowser } from "./model-browser"
import { PlaygroundTab } from "./playground-tab"
import { SDKProvider } from "./sdk-provider"
import { ComingSoonSection, type ComingSoonVariant } from "./coming-soon-section"
import {
  type ModelCapability,
  type ModelRow,
  type StudioBootstrap,
} from "../_types"

export type ModelTab = "models" | "playground" | "presets" | "voices"

interface Props {
  bootstrap: StudioBootstrap
  capability: ModelCapability
  initialTab: ModelTab
  hasChannel: boolean
  /** SDK config — only used if/when the user opens the Playground tab. */
  sdkBaseURL: string
  sdkToken: string | null
  sdkGameId: string | null
}

/**
 * Models capability page shell.
 *
 * The user-visible tab nav is the **sidebar drill** (see `dashboard-sidebar.tsx`
 * and `dashboard-mobile-nav.tsx`) — not in-page `<Tabs>`. This shell just
 * switches on `?tab=` to render exactly one of:
 *
 *   models     → <ModelBrowser>           (catalog, default)
 *   playground → <PlaygroundTab>          (lazy SDK init)
 *   presets    → <ComingSoonSection presets ...>  (text + image only)
 *   voices     → <ComingSoonSection voices ...>   (voice only)
 *
 * Selected model is per-capability and persisted in `?model=`. Picking a card
 * in the catalog navigates to `?tab=playground&model=<picked>` so the
 * Playground mounts pre-selected. SDKProvider stays mounted once visited so
 * tab toggles don't re-run the "Connecting to PlayKit API…" init each time.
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

  const tab = initialTab

  // Mount SDKProvider once Playground has been opened so flipping between
  // catalog → playground → catalog doesn't re-init on every visit.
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

  // Sync `?model=` whenever selectedModel changes (tab is URL-owned now —
  // sidebar drill links handle that, no setState needed here).
  React.useEffect(() => {
    const next = new URLSearchParams(searchParams?.toString() ?? "")
    let dirty = false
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
  }, [selectedModel, pathname, router, searchParams])

  // Clicking a card in the catalog jumps to Playground with that model
  // pre-selected — Portal-style "click to test" CTA.
  const onPickFromBrowser = React.useCallback(
    (m: ModelRow) => {
      setSelectedModel(m.modelName)
      const next = new URLSearchParams(searchParams?.toString() ?? "")
      next.set("tab", "playground")
      next.set("model", m.modelName)
      router.push(`${pathname}?${next.toString()}`, { scroll: false })
    },
    [pathname, router, searchParams],
  )

  const selectedRow: ModelRow | null = React.useMemo(() => {
    if (!selectedModel) return null
    return visibleModels.find((m) => m.modelName === selectedModel) ?? null
  }, [visibleModels, selectedModel])

  // --------------------------- render ---------------------------

  if (tab === "presets" || tab === "voices") {
    return (
      <ComingSoonSection
        variant={tab as ComingSoonVariant}
        capability={capability}
      />
    )
  }

  if (tab === "playground") {
    const playground = (
      <PlaygroundTab
        capability={capability}
        model={selectedRow}
        hasChannel={hasChannel}
        gameId={bootstrap.currentChannelId || null}
      />
    )
    return (
      <div className="rounded-lg border bg-card">
        {playgroundOpened ? (
          sdkReady && sdkToken && sdkGameId ? (
            <SDKProvider
              gameId={sdkGameId}
              token={sdkToken}
              baseURL={sdkBaseURL}
            >
              {playground}
            </SDKProvider>
          ) : (
            playground
          )
        ) : null}
      </div>
    )
  }

  // Default: catalog
  return (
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
  )
}
