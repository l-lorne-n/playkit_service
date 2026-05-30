"use client"

import * as React from "react"
import { useRouter, usePathname } from "next/navigation"
import { useTranslations } from "next-intl"
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
  Button,
} from "@playkit/ui"
import { Search, Sparkles, X } from "lucide-react"
import { DASHBOARD_NAV } from "./dashboard-nav-data"

type PaletteContextValue = {
  open: boolean
  setOpen: (v: boolean) => void
  registerExtra: (id: string, items: PaletteItem[]) => void
  unregisterExtra: (id: string) => void
}

export type PaletteKind = "navigate" | "action" | "content"

export type PaletteItem = {
  /** Stable id. */
  id: string
  /** Display label. */
  label: string
  /** Optional subtitle/category. Falls back to parentPath breadcrumb if absent. */
  hint?: string
  /** Optional shortcut display. */
  shortcut?: string
  /** Heading group this item belongs to. */
  group: string
  onSelect: () => void
  /** Breadcrumb of ancestors, e.g. ['Models', 'Text', 'Playground']. */
  parentPath?: string[]
  /** Default 'navigate'. Controls which filter pill the item lives under. */
  kind?: PaletteKind
  /** Extra search keywords (aliases, translations). */
  keywords?: string[]
  /** Optional iconName lookup hint (not rendered in PR 1, room for PR 2). */
  iconName?: string
}

const PaletteContext = React.createContext<PaletteContextValue | null>(null)

// ─────────────────────────── Frecency (localStorage) ──────────────────────────

const FRECENCY_KEY = "playkit.cmdk.frecency.v1"
const RECENT_LIMIT = 5
const FRECENCY_HALFLIFE_MS = 14 * 24 * 60 * 60 * 1000 // 14 days

type FrecencyMap = Record<string, { count: number; lastUsed: number }>

function readFrecency(): FrecencyMap {
  if (typeof window === "undefined") return {}
  try {
    const raw = window.localStorage.getItem(FRECENCY_KEY)
    return raw ? (JSON.parse(raw) as FrecencyMap) : {}
  } catch {
    return {}
  }
}

/**
 * Records a palette selection in localStorage for frecency-based Recent ranking.
 * Idempotent and safe to call from any client component.
 */
export function recordPaletteSelection(id: string) {
  if (typeof window === "undefined") return
  const f = readFrecency()
  const cur = f[id] ?? { count: 0, lastUsed: 0 }
  f[id] = { count: cur.count + 1, lastUsed: Date.now() }
  try {
    window.localStorage.setItem(FRECENCY_KEY, JSON.stringify(f))
  } catch {
    // Quota errors / private mode — silently drop.
  }
}

function frecencyScore(entry: { count: number; lastUsed: number }): number {
  const ageMs = Date.now() - entry.lastUsed
  const decay = Math.exp(-ageMs / FRECENCY_HALFLIFE_MS)
  return entry.count * decay
}

// ────────────────────────────── Scope derivation ──────────────────────────────

/**
 * The active scope chip. URL-based: nav items are matched by their href prefix
 * (locale-agnostic). Extras stay visible by default — PR 2 can opt-in to
 * stricter scoping by including the prefix in their `id` (`nav:<prefix>...`).
 */
type Scope = { key: string; label: string; routePrefix: string }

function deriveScope(pathname: string): Scope | null {
  const m = pathname.match(/^\/models\/([^/?]+)/)
  if (m) {
    const cap = m[1]
    const label = cap === "3d" ? "3D" : cap.charAt(0).toUpperCase() + cap.slice(1)
    return {
      key: `models:${cap}`,
      label: `Models · ${label}`,
      routePrefix: `/models/${cap}`,
    }
  }
  if (pathname.startsWith("/observe"))
    return { key: "observe", label: "Observe", routePrefix: "/observe" }
  if (pathname.startsWith("/configure"))
    return { key: "configure", label: "Configure", routePrefix: "/configure" }
  if (pathname.startsWith("/monetize"))
    return { key: "monetize", label: "Monetize", routePrefix: "/monetize" }
  if (pathname.startsWith("/dev"))
    return { key: "microbackend", label: "Microbackend", routePrefix: "/dev" }
  return null
}

function itemMatchesScope(item: PaletteItem, scope: Scope): boolean {
  // Nav items: match by href prefix (id is `nav:<href>`).
  if (item.id.startsWith("nav:")) {
    const href = item.id.slice("nav:".length)
    return href.startsWith(scope.routePrefix)
  }
  // Extras: stay visible by default. PR 2 features wanting strict scope can
  // namespace their id like `nav:/models/text/...`.
  return true
}

// ─────────────────────────────────── Provider ─────────────────────────────────

export function CommandPaletteProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false)
  const [extras, setExtras] = React.useState<Map<string, PaletteItem[]>>(new Map())

  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen((prev) => !prev)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const registerExtra = React.useCallback((id: string, items: PaletteItem[]) => {
    setExtras((prev) => {
      const next = new Map(prev)
      next.set(id, items)
      return next
    })
  }, [])
  const unregisterExtra = React.useCallback((id: string) => {
    setExtras((prev) => {
      if (!prev.has(id)) return prev
      const next = new Map(prev)
      next.delete(id)
      return next
    })
  }, [])

  const ctxValue = React.useMemo(
    () => ({ open, setOpen, registerExtra, unregisterExtra }),
    [open, registerExtra, unregisterExtra],
  )

  const allExtras = React.useMemo(() => {
    const out: PaletteItem[] = []
    for (const arr of extras.values()) out.push(...arr)
    return out
  }, [extras])

  return (
    <PaletteContext.Provider value={ctxValue}>
      {children}
      <CommandPalette open={open} onOpenChange={setOpen} extras={allExtras} />
    </PaletteContext.Provider>
  )
}

export function CommandPaletteTrigger({ className }: { className?: string }) {
  const ctx = React.useContext(PaletteContext)
  const t = useTranslations("dashboard.shell")
  const [isMac, setIsMac] = React.useState(true)

  React.useEffect(() => {
    setIsMac(
      typeof navigator !== "undefined" &&
        /Mac|iPod|iPhone|iPad/.test(navigator.userAgent),
    )
  }, [])

  if (!ctx) return null
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => ctx.setOpen(true)}
      className={className ?? "h-7 gap-2 px-2 text-[12px] text-muted-foreground"}
    >
      <Search className="h-3.5 w-3.5" />
      <span>{t("palette.trigger")}</span>
      <span className="ml-1 rounded border bg-muted px-1 py-0.5 font-mono text-[10px]">
        {isMac ? "⌘K" : "Ctrl+K"}
      </span>
    </Button>
  )
}

/**
 * Client hook for feature routes (e.g. AI Studio, Playground) to register their
 * own entries — sections, params, actions — into the global Cmd+K palette.
 * The items are removed automatically on unmount.
 *
 * Always pass a stable `id` and a memoised `items` array.
 */
export function useCommandPaletteExtras(id: string, items: PaletteItem[]) {
  const ctx = React.useContext(PaletteContext)
  React.useEffect(() => {
    if (!ctx) return
    ctx.registerExtra(id, items)
    return () => ctx.unregisterExtra(id)
  }, [ctx, id, items])
}

// ───────────────────────────────── Palette UI ─────────────────────────────────

type FilterKey = "all" | "pages" | "actions" | "settings"
const FILTERS: ReadonlyArray<FilterKey> = ["all", "pages", "actions", "settings"]

function itemMatchesFilter(item: PaletteItem, filter: FilterKey): boolean {
  if (filter === "all") return true
  const kind = item.kind ?? "navigate"
  if (filter === "actions") return kind === "action"
  if (filter === "pages") return kind === "navigate"
  if (filter === "settings") {
    const top = item.parentPath?.[0]?.toLowerCase() ?? ""
    return (
      top === "settings" ||
      top === "account" ||
      top === "configure" ||
      top === "org"
    )
  }
  return true
}

function CommandPalette({
  open,
  onOpenChange,
  extras,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  extras: PaletteItem[]
}) {
  const router = useRouter()
  const pathname = usePathname() ?? "/"
  const t = useTranslations("dashboard.shell")
  const [query, setQuery] = React.useState("")
  const [filter, setFilter] = React.useState<FilterKey>("all")
  const [scope, setScope] = React.useState<Scope | null>(null)

  // Reset transient state when the dialog opens; derive default scope from URL.
  React.useEffect(() => {
    if (open) {
      setQuery("")
      setFilter("all")
      setScope(deriveScope(pathname))
    }
  }, [open, pathname])

  // Number-key shortcuts for filter pills (1..N), only when query is empty.
  React.useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (query.length > 0) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const idx = parseInt(e.key, 10) - 1
      if (Number.isInteger(idx) && idx >= 0 && idx < FILTERS.length) {
        const next = FILTERS[idx]
        if (next) {
          e.preventDefault()
          setFilter(next)
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, query])

  // Build the canonical item universe: nav (as navigate kind) + extras.
  const navItems = React.useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = []
    for (const group of DASHBOARD_NAV) {
      const groupLabel = group.titleKey ? t(group.titleKey) : ""
      for (const item of group.items) {
        if (item.disabled) continue
        const label = t(item.titleKey)
        const parentPath = groupLabel ? [groupLabel] : undefined
        out.push({
          id: `nav:${item.href}`,
          label,
          group: groupLabel || t("palette.section.results"),
          parentPath,
          kind: "navigate",
          shortcut: item.href,
          onSelect: () => {
            router.push(item.href)
            recordPaletteSelection(`nav:${item.href}`)
            onOpenChange(false)
          },
        })
      }
    }
    return out
  }, [router, t, onOpenChange])

  const allItems = React.useMemo<PaletteItem[]>(() => {
    // extras wrap onSelect to record frecency + close dialog.
    const wrappedExtras = extras.map((it) => ({
      ...it,
      onSelect: () => {
        it.onSelect()
        recordPaletteSelection(it.id)
        onOpenChange(false)
      },
    }))
    return [...wrappedExtras, ...navItems]
  }, [extras, navItems, onOpenChange])

  // Apply scope + filter to get the visible universe.
  const visibleItems = React.useMemo(() => {
    return allItems.filter((it) => {
      if (scope && !itemMatchesScope(it, scope)) return false
      if (!itemMatchesFilter(it, filter)) return false
      return true
    })
  }, [allItems, scope, filter])

  // Recent: ids with frecency that still exist in visibleItems.
  const recentItems = React.useMemo<PaletteItem[]>(() => {
    if (!open) return []
    const f = readFrecency()
    const ids = Object.keys(f)
    if (ids.length === 0) return []
    const byId = new Map(visibleItems.map((it) => [it.id, it]))
    return ids
      .map((id) => ({ id, item: byId.get(id), score: frecencyScore(f[id]!) }))
      .filter((r): r is { id: string; item: PaletteItem; score: number } =>
        Boolean(r.item),
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, RECENT_LIMIT)
      .map((r) => r.item)
  }, [open, visibleItems])

  // Three-section split of visible items by kind, excluding ones already in Recent.
  const recentIds = React.useMemo(() => new Set(recentItems.map((it) => it.id)), [
    recentItems,
  ])

  const actionItems = React.useMemo(
    () => visibleItems.filter((it) => it.kind === "action" && !recentIds.has(it.id)),
    [visibleItems, recentIds],
  )
  const resultItems = React.useMemo(
    () =>
      visibleItems.filter(
        (it) => (it.kind ?? "navigate") !== "action" && !recentIds.has(it.id),
      ),
    [visibleItems, recentIds],
  )

  // Sub-group Results by `group`.
  const resultGroups = React.useMemo(() => {
    const m = new Map<string, PaletteItem[]>()
    for (const it of resultItems) {
      const arr = m.get(it.group) ?? []
      arr.push(it)
      m.set(it.group, arr)
    }
    return Array.from(m.entries())
  }, [resultItems])

  // Total visible (after scope+filter+query) for footer count.
  const totalVisible = visibleItems.length

  const showPills = query.length === 0

  // Clear scope on Backspace when input is empty.
  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && scope && query.length === 0) {
      e.preventDefault()
      setScope(null)
    }
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      {/* Custom input row with scope chip */}
      <div
        className="flex min-w-0 items-center gap-2 border-b px-3"
        cmdk-input-wrapper=""
      >
        <Search className="h-4 w-4 shrink-0 opacity-50" />
        {scope && (
          <span className="flex shrink-0 items-center gap-1 rounded-md border bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            {scope.label}
            <button
              type="button"
              aria-label={t("palette.scope.clear")}
              className="-mr-0.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded-sm hover:bg-foreground/10"
              onClick={() => setScope(null)}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
        <CommandInput
          value={query}
          onValueChange={setQuery}
          onKeyDown={handleInputKeyDown}
          placeholder={t("palette.placeholder")}
          className="flex-1 border-0 px-0"
        />
      </div>

      {/* Filter pills — only when query is empty */}
      {showPills && (
        <div className="flex flex-wrap items-center gap-1 border-b px-3 py-2">
          {FILTERS.map((key, i) => {
            const active = filter === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={
                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] " +
                  (active
                    ? "bg-foreground text-background"
                    : "bg-muted text-muted-foreground hover:bg-muted/70")
                }
              >
                <span>{t(`palette.filter.${key}`)}</span>
                <span
                  className={
                    "font-mono text-[9px] " +
                    (active ? "opacity-70" : "opacity-50")
                  }
                >
                  {i + 1}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <CommandList>
        <CommandEmpty>{t("palette.empty")}</CommandEmpty>

        {/* Recent (only when query is empty and there's something to show) */}
        {showPills && recentItems.length > 0 && (
          <CommandGroup heading={t("palette.section.recent")}>
            {recentItems.map((item) => (
              <PaletteRow key={`recent-${item.id}`} item={item} />
            ))}
          </CommandGroup>
        )}

        {/* Actions */}
        {actionItems.length > 0 && (
          <CommandGroup heading={t("palette.section.actions")}>
            {actionItems.map((item) => (
              <PaletteRow key={`action-${item.id}`} item={item} />
            ))}
          </CommandGroup>
        )}

        {/* Results — sub-grouped by `group` */}
        {resultGroups.map(([groupLabel, items]) => (
          <CommandGroup
            key={`result-${groupLabel}`}
            heading={groupLabel || t("palette.section.results")}
          >
            {items.map((item) => (
              <PaletteRow key={`result-${item.id}`} item={item} />
            ))}
          </CommandGroup>
        ))}
      </CommandList>

      {/* Persistent keyboard footer */}
      <div className="flex items-center justify-between gap-3 border-t bg-muted/30 px-3 py-1.5 text-[10px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-3">
          <FooterHint keys="↑↓" label={t("palette.footer.navigate")} />
          <FooterHint keys="↵" label={t("palette.footer.open")} />
          <FooterHint keys="esc" label={t("palette.footer.close")} />
        </div>
        <span className="shrink-0 tabular-nums">
          {t("palette.footer.results", { count: totalVisible })}
        </span>
      </div>
    </CommandDialog>
  )
}

function FooterHint({ keys, label }: { keys: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <kbd className="rounded border bg-background px-1 py-px font-mono text-[9px]">
        {keys}
      </kbd>
      <span>{label}</span>
    </span>
  )
}

function PaletteRow({ item }: { item: PaletteItem }) {
  const isAction = item.kind === "action"
  const breadcrumb =
    item.parentPath && item.parentPath.length > 0
      ? item.parentPath.join(" › ")
      : item.hint
  // cmdk searches the item's `value`. Stuff breadcrumb + keywords in so
  // "temperature" / "温度" / "playground" all hit the same row.
  const cmdkValue = [
    item.label,
    ...(item.parentPath ?? []),
    ...(item.keywords ?? []),
    item.id,
  ]
    .join(" ")
    .toLowerCase()
  return (
    <CommandItem value={cmdkValue} onSelect={() => item.onSelect()} className="gap-2">
      {isAction ? (
        <Sparkles className="h-3.5 w-3.5" />
      ) : (
        <span className="inline-block h-3.5 w-3.5 shrink-0 rounded-sm bg-muted-foreground/15" />
      )}
      <span className="min-w-0 truncate">{item.label}</span>
      {breadcrumb && (
        <span className="ml-auto min-w-0 max-w-[55%] truncate text-[10px] text-muted-foreground">
          {breadcrumb}
        </span>
      )}
      {item.shortcut && !breadcrumb && (
        <CommandShortcut className="min-w-0 max-w-[45%] truncate text-[10px]">
          {item.shortcut}
        </CommandShortcut>
      )}
    </CommandItem>
  )
}
