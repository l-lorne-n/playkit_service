"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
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
import { Search, Sparkles } from "lucide-react"
import { DASHBOARD_NAV } from "./dashboard-nav-data"

type PaletteContextValue = {
  open: boolean
  setOpen: (v: boolean) => void
  registerExtra: (id: string, items: PaletteItem[]) => void
  unregisterExtra: (id: string) => void
}

export type PaletteItem = {
  /** Stable id. */
  id: string
  /** Display label. */
  label: string
  /** Optional subtitle/category. */
  hint?: string
  /** Optional shortcut display. */
  shortcut?: string
  /** Heading group this item belongs to. */
  group: string
  onSelect: () => void
}

const PaletteContext = React.createContext<PaletteContextValue | null>(null)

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
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        extras={allExtras}
      />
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
 * Client hook for feature routes (e.g. AI Studio) to register their own
 * entries — models, commands, etc. — into the global Cmd+K palette.
 * The items are removed automatically on unmount.
 */
export function useCommandPaletteExtras(id: string, items: PaletteItem[]) {
  const ctx = React.useContext(PaletteContext)
  React.useEffect(() => {
    if (!ctx) return
    ctx.registerExtra(id, items)
    return () => ctx.unregisterExtra(id)
  }, [ctx, id, items])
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
  const t = useTranslations("dashboard.shell")

  const go = (href: string) => {
    router.push(href)
    onOpenChange(false)
  }

  // Group extras by their `group` field.
  const grouped = React.useMemo(() => {
    const m = new Map<string, PaletteItem[]>()
    for (const item of extras) {
      if (!m.has(item.group)) m.set(item.group, [])
      m.get(item.group)!.push(item)
    }
    return m
  }, [extras])

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder={t("palette.placeholder")} />
      <CommandList>
        <CommandEmpty>{t("palette.empty")}</CommandEmpty>
        {Array.from(grouped.entries()).map(([group, items]) => (
          <CommandGroup key={`extra-${group}`} heading={group}>
            {items.map((item) => (
              <CommandItem
                key={item.id}
                onSelect={() => {
                  item.onSelect()
                  onOpenChange(false)
                }}
                className="gap-2"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className="min-w-0 truncate">{item.label}</span>
                {item.hint && (
                  <span className="ml-auto min-w-0 max-w-[45%] truncate text-[10px] text-muted-foreground">
                    {item.hint}
                  </span>
                )}
                {item.shortcut && (
                  <CommandShortcut className="min-w-0 max-w-[45%] truncate text-[10px]">
                    {item.shortcut}
                  </CommandShortcut>
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
        {DASHBOARD_NAV.map((group, idx) => (
          <CommandGroup
            key={group.titleKey ?? `cmd-group-${idx}`}
            heading={group.titleKey ? t(group.titleKey) : undefined}
          >
            {group.items.map((item) => (
              <CommandItem
                key={`${item.href}-${item.titleKey}`}
                onSelect={() => go(item.href)}
                className="gap-2"
              >
                <item.icon className="h-4 w-4" />
                <span className="min-w-0 truncate">{t(item.titleKey)}</span>
                <CommandShortcut className="min-w-0 max-w-[45%] truncate text-[10px]">
                  {item.href}
                </CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  )
}
