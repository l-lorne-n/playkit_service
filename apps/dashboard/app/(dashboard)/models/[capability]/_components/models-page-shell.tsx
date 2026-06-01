"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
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

  const t = useTranslations("dashboard.shell")
  const tab = initialTab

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

  // Mobile: track whether the detail+playground pane is shown (list → tap → pane).
  const [mobileShowDetail, setMobileShowDetail] = React.useState(
    Boolean(bootstrap.initialModel),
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

  // ── Playground (rendered inline below the detail; SDKProvider is
  //    non-blocking — it shows "Connecting…" until the SDK initializes). ──
  const playgroundPanel = (
    <PlaygroundTab
      capability={capability}
      model={selectedRow}
      hasChannel={hasChannel}
      gameId={bootstrap.currentChannelId || null}
    />
  )
  const playgroundWrapped =
    sdkReady && sdkToken && sdkGameId ? (
      <SDKProvider gameId={sdkGameId} token={sdkToken} baseURL={sdkBaseURL}>
        {playgroundPanel}
      </SDKProvider>
    ) : (
      playgroundPanel
    )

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

  // ── Merged right pane: model detail (top) + inline Playground (bottom) ──
  // "通用模型" / out-of-box: pick a model on the left, see its specs and try it
  // in one view. Detail sits up top (capped, scrolls if long); the Playground
  // fills the rest so its message composer stays pinned at the visible bottom
  // (the affordance that signals "type here"). Empty selection → just the
  // detail empty-state, full height.
  const detailWithPlayground = (onBack?: () => void) => {
    if (!selectedRow) {
      return <ModelDetailPanel model={null} inline onBack={onBack} />
    }
    return (
      <div className="flex h-full flex-col">
        <div className="max-h-[45%] shrink-0 overflow-y-auto">
          <ModelDetailPanel model={selectedRow} inline onBack={onBack} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col border-t">
          <p className="shrink-0 px-5 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {t("models.tab.playground")}
          </p>
          <div className="min-h-0 flex-1 overflow-hidden">{playgroundWrapped}</div>
        </div>
      </div>
    )
  }

  // The playground panels are chat/generation layouts: composer pinned at the
  // bottom, transcript scrolling internally. That requires this shell to have a
  // DEFINITE height — it's the only definite-height node in the chain (every
  // ancestor up to SidebarProvider is `min-h-svh`, a floor, never a ceiling), and
  // that definiteness is what lets the inner `flex-1 overflow-y-auto` regions
  // scroll instead of growing the page and pushing the composer below the fold.
  // So we can't swap this for `flex-1`/content-stretch.
  //
  // What we CAN do is make the height exact instead of a hand-tuned guess: fill
  // the viewport minus the real chrome — the header (`--header-height`, set on
  // SidebarProvider) and the content wrapper's own vertical padding (layout.tsx:
  // `p-4 pb-20` → 6rem below lg; `lg:p-5 lg:pb-5` → 2.5rem at lg). This removes
  // the old `8rem` fudge (which left a gap and ignored the breakpoint padding
  // change). `min-h-[480px]` keeps a usable floor on very short viewports.
  // (The optional ViewAllBanner is still unaccounted for — same as before.)
  return (
    <div className="flex h-[calc(100dvh_-_var(--header-height)_-_6rem)] lg:h-[calc(100dvh_-_var(--header-height)_-_2.5rem)] min-h-[480px] overflow-hidden rounded-lg border bg-card">
      {/* ── Desktop split layout (md+) ───────────────────────────────────── */}
      <div className="hidden w-72 shrink-0 flex-col border-r md:flex">
        {browser}
      </div>
      <div className="hidden flex-1 flex-col md:flex">
        {detailWithPlayground()}
      </div>

      {/* ── Mobile single-panel layout (<md) ─────────────────────────────── */}
      <div className="flex flex-1 flex-col md:hidden">
        {mobileShowDetail
          ? detailWithPlayground(() => setMobileShowDetail(false))
          : browser}
      </div>
    </div>
  )
}
