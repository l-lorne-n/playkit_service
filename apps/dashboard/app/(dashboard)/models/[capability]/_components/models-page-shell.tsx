"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ModelBrowser } from "./model-browser"
import { ModelDetailPanel } from "./model-detail-panel"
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
  sdkBaseURL: string
  sdkToken: string | null
  sdkGameId: string | null
}

/**
 * Models capability page shell — master-detail split layout.
 *
 * Desktop (md+): ModelBrowser always mounted on the left. Right panel switches:
 *   models     → ModelDetailPanel  (specs + "Try in Playground" CTA)
 *   playground → PlaygroundTab     (SDK panel; SDKProvider mounted lazily)
 *
 * Mobile (<md): single-panel view.
 *   models, no selection → ModelBrowser list full-width
 *   models, model picked → ModelDetailPanel with back button
 *   playground           → PlaygroundTab full-width
 *
 * SDKProvider is mounted lazily (only once playground is first visited) so the
 * catalog view never waits on SDK initialization.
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

  // Mobile: track whether the detail panel is shown (list → card tap → detail).
  const [mobileShowDetail, setMobileShowDetail] = React.useState(
    initialTab === "playground",
  )

  const handleToggleFavorite = React.useCallback((modelName: string) => {
    setFavorites((prev) => {
      const next = new Set(prev)
      if (next.has(modelName)) next.delete(modelName)
      else next.add(modelName)
      return next
    })
  }, [])

  // Sync ?model= param when selectedModel changes.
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

  // Selecting a model from the browser: update detail panel (desktop) + show
  // detail on mobile.
  const onSelectModel = React.useCallback((m: ModelRow) => {
    setSelectedModel(m.modelName)
    setMobileShowDetail(true)
  }, [])

  // Navigate to playground tab (used by "Try in Playground" CTA and from
  // playground-tab clicks when already on playground).
  const navigateToPlayground = React.useCallback(() => {
    const next = new URLSearchParams(searchParams?.toString() ?? "")
    next.set("tab", "playground")
    if (selectedModel) next.set("model", selectedModel)
    router.push(`${pathname}?${next.toString()}`, { scroll: false })
    setPlaygroundOpened(true)
    setMobileShowDetail(true)
  }, [pathname, router, searchParams, selectedModel])

  const selectedRow: ModelRow | null = React.useMemo(() => {
    if (!selectedModel) return null
    return visibleModels.find((m) => m.modelName === selectedModel) ?? null
  }, [visibleModels, selectedModel])

  // ── Coming Soon tabs (disabled in nav; only reachable via hand-typed URL) ──
  if (tab === "presets" || tab === "voices") {
    return (
      <ComingSoonSection
        variant={tab as ComingSoonVariant}
        capability={capability}
      />
    )
  }

  // ── Playground panel (wraps SDKProvider lazily) ──
  const playgroundPanel = (
    <PlaygroundTab
      capability={capability}
      model={selectedRow}
      hasChannel={hasChannel}
      gameId={bootstrap.currentChannelId || null}
    />
  )

  const playgroundRight = playgroundOpened ? (
    sdkReady && sdkToken && sdkGameId ? (
      <SDKProvider gameId={sdkGameId} token={sdkToken} baseURL={sdkBaseURL}>
        {playgroundPanel}
      </SDKProvider>
    ) : (
      playgroundPanel
    )
  ) : null

  // ── Browser (shared left panel) ──
  const browser = (
    <ModelBrowser
      models={visibleModels}
      capability={capability}
      selectedModel={selectedModel}
      search={search}
      onSearch={setSearch}
      favorites={favorites}
      onToggleFavorite={handleToggleFavorite}
      platformDefaults={bootstrap.platformDefaults}
      onSelect={onSelectModel}
    />
  )

  return (
    <div className="flex h-[calc(100dvh-8rem)] min-h-[480px] overflow-hidden rounded-lg border bg-card">
      {/* ── Desktop split layout (md+) ───────────────────────────────────── */}
      <div className="hidden w-72 shrink-0 flex-col border-r md:flex">
        {browser}
      </div>

      <div className="hidden flex-1 flex-col md:flex">
        {tab === "playground" ? playgroundRight : (
          <ModelDetailPanel
            model={selectedRow}
            onTryInPlayground={navigateToPlayground}
          />
        )}
      </div>

      {/* ── Mobile single-panel layout (<md) ─────────────────────────────── */}
      <div className="flex flex-1 flex-col md:hidden">
        {tab === "playground" ? (
          playgroundRight
        ) : mobileShowDetail ? (
          <ModelDetailPanel
            model={selectedRow}
            onTryInPlayground={navigateToPlayground}
            onBack={() => setMobileShowDetail(false)}
          />
        ) : (
          browser
        )}
      </div>
    </div>
  )
}
