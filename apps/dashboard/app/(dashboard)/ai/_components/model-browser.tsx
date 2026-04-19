"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Star, StarOff, Search, Sparkles } from "lucide-react"
import { Badge, Button, Input, ScrollArea, cn } from "@playkit/ui"
import { useAction } from "@playkit/console/hooks"
import { addFavoriteAction, removeFavoriteAction } from "../_actions"
import {
  ALL_CAPABILITIES,
  type ModelCapability,
  type ModelRow,
  type MyDefaultMap,
  type PlatformDefaultMap,
} from "../_types"

interface Props {
  models: ModelRow[]
  selectedModel: string | null
  capabilityFilter: ModelCapability[]
  search: string
  favorites: Set<string>
  platformDefaults: PlatformDefaultMap
  myDefaults: MyDefaultMap
  currentChannelId: string | null
  onSelect: (model: ModelRow) => void
  onCapabilityToggle: (cap: ModelCapability) => void
  onSearch: (value: string) => void
  searchInputRef: React.RefObject<HTMLInputElement | null>
}

export function ModelBrowser({
  models,
  selectedModel,
  capabilityFilter,
  search,
  favorites,
  platformDefaults,
  myDefaults,
  currentChannelId,
  onSelect,
  onCapabilityToggle,
  onSearch,
  searchInputRef,
}: Props) {
  const t = useTranslations("dashboard.aiStudio")

  const addFav = useAction(addFavoriteAction, { errorToast: true })
  const removeFav = useAction(removeFavoriteAction, { errorToast: true })

  const platformDefaultModelNames = React.useMemo(
    () => new Set(Object.values(platformDefaults)),
    [platformDefaults],
  )

  const myDefaultModelNames = React.useMemo(() => {
    const s = new Set<string>()
    for (const k of Object.keys(myDefaults)) {
      s.add(myDefaults[k as keyof typeof myDefaults].modelName)
    }
    return s
  }, [myDefaults])

  const filtered = React.useMemo(() => {
    const lower = search.trim().toLowerCase()
    return models.filter((m) => {
      if (capabilityFilter.length > 0 && !capabilityFilter.includes(m.modelType)) return false
      if (!lower) return true
      return (
        m.modelName.toLowerCase().includes(lower) ||
        (m.series ?? "").toLowerCase().includes(lower) ||
        (m.description ?? "").toLowerCase().includes(lower)
      )
    })
  }, [models, capabilityFilter, search])

  const groups = React.useMemo(() => {
    const mine = filtered.filter((m) => myDefaultModelNames.has(m.modelName))
    const platform = filtered.filter(
      (m) => platformDefaultModelNames.has(m.modelName) && !myDefaultModelNames.has(m.modelName),
    )
    const rest = filtered.filter(
      (m) =>
        !platformDefaultModelNames.has(m.modelName) && !myDefaultModelNames.has(m.modelName),
    )
    return { mine, platform, rest }
  }, [filtered, platformDefaultModelNames, myDefaultModelNames])

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex h-10 items-center gap-2 border-b px-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchInputRef}
            placeholder={t("browser.searchPlaceholder")}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            className="h-7 pl-7 text-[12px]"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1 border-b px-2 py-2">
        {ALL_CAPABILITIES.map((cap) => {
          const active = capabilityFilter.includes(cap)
          return (
            <button
              key={cap}
              type="button"
              onClick={() => onCapabilityToggle(cap)}
              aria-pressed={active}
              className={cn(
                "h-6 rounded-full border px-2 text-[11px] font-medium transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-muted-foreground hover:bg-accent",
              )}
            >
              {t(`capability.${cap}`)}
            </button>
          )
        })}
      </div>

      <ScrollArea className="flex-1">
        <div className="px-2 py-2">
          {groups.mine.length > 0 && (
            <Section
              title={t("browser.myDefaults", { count: groups.mine.length })}
              icon={<Star className="h-3 w-3 fill-amber-400 stroke-amber-500" />}
            >
              {groups.mine.map((m) => (
                <ModelRowItem
                  key={m.id}
                  model={m}
                  selected={selectedModel === m.modelName}
                  isFavorite={favorites.has(m.modelName)}
                  isMyDefault={myDefaultModelNames.has(m.modelName)}
                  isPlatformDefault={platformDefaultModelNames.has(m.modelName)}
                  onSelect={() => onSelect(m)}
                  onToggleFav={() =>
                    favorites.has(m.modelName)
                      ? removeFav.run({ modelName: m.modelName })
                      : addFav.run({ modelName: m.modelName })
                  }
                />
              ))}
            </Section>
          )}

          {groups.platform.length > 0 && (
            <Section
              title={t("browser.platformDefaults", { count: groups.platform.length })}
              icon={<Sparkles className="h-3 w-3 text-primary" />}
            >
              {groups.platform.map((m) => (
                <ModelRowItem
                  key={m.id}
                  model={m}
                  selected={selectedModel === m.modelName}
                  isFavorite={favorites.has(m.modelName)}
                  isMyDefault={myDefaultModelNames.has(m.modelName)}
                  isPlatformDefault={platformDefaultModelNames.has(m.modelName)}
                  onSelect={() => onSelect(m)}
                  onToggleFav={() =>
                    favorites.has(m.modelName)
                      ? removeFav.run({ modelName: m.modelName })
                      : addFav.run({ modelName: m.modelName })
                  }
                />
              ))}
            </Section>
          )}

          <Section title={t("browser.all", { count: groups.rest.length })}>
            {groups.rest.length === 0 && (
              <div className="p-3 text-center text-[12px] text-muted-foreground">
                {t("browser.noResults")}
              </div>
            )}
            {groups.rest.map((m) => (
              <ModelRowItem
                key={m.id}
                model={m}
                selected={selectedModel === m.modelName}
                isFavorite={favorites.has(m.modelName)}
                isMyDefault={myDefaultModelNames.has(m.modelName)}
                isPlatformDefault={platformDefaultModelNames.has(m.modelName)}
                onSelect={() => onSelect(m)}
                onToggleFav={() =>
                  favorites.has(m.modelName)
                    ? removeFav.run({ modelName: m.modelName })
                    : addFav.run({ modelName: m.modelName })
                }
              />
            ))}
          </Section>

          {!currentChannelId && (
            <p className="mt-3 rounded-md border border-dashed p-2 text-[11px] text-muted-foreground">
              {t("browser.selectChannelHint")}
            </p>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}

function Section({
  title,
  icon,
  children,
}: {
  title: string
  icon?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="mb-3">
      <div className="mb-1 flex items-center gap-1 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {icon}
        <span>{title}</span>
      </div>
      <div className="flex flex-col">{children}</div>
    </div>
  )
}

function ModelRowItem({
  model,
  selected,
  isFavorite,
  isMyDefault,
  isPlatformDefault,
  onSelect,
  onToggleFav,
}: {
  model: ModelRow
  selected: boolean
  isFavorite: boolean
  isMyDefault: boolean
  isPlatformDefault: boolean
  onSelect: () => void
  onToggleFav: () => void
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onSelect()
        }
      }}
      className={cn(
        "group flex h-10 cursor-pointer items-center gap-2 rounded-md border-l-2 px-2 text-[12px] transition-colors",
        selected
          ? "border-l-primary bg-accent text-foreground"
          : "border-l-transparent hover:bg-accent/50",
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-1 truncate font-medium">
          <span className="truncate">{model.modelName}</span>
          {isMyDefault && <span className="text-[9px] text-amber-500">●</span>}
          {isPlatformDefault && !isMyDefault && (
            <span className="text-[9px] text-primary">●</span>
          )}
        </div>
        <div className="flex items-center gap-1 truncate text-[10px] text-muted-foreground">
          <Badge variant="outline" className="h-4 px-1 text-[9px] leading-none">
            {model.modelType}
          </Badge>
          {model.series && <span className="truncate">{model.series}</span>}
        </div>
      </div>
      <Button
        size="icon"
        variant="ghost"
        className="h-6 w-6 shrink-0 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 aria-[pressed=true]:opacity-100"
        aria-pressed={isFavorite}
        onClick={(e) => {
          e.stopPropagation()
          onToggleFav()
        }}
      >
        {isFavorite ? (
          <Star className="h-3 w-3 fill-amber-400 stroke-amber-500" />
        ) : (
          <StarOff className="h-3 w-3" />
        )}
      </Button>
    </div>
  )
}
