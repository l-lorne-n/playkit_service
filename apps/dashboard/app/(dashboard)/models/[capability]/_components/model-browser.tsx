"use client"

import * as React from "react"
import { useLocale, useTranslations } from "next-intl"
import { Star, StarOff, Search, ChevronDown, ChevronUp } from "lucide-react"
import { Badge, Button, Input, ScrollArea, cn } from "@playkit/ui"
import { getLocalizedText } from "@/lib/i18n-utils"
import { useAction } from "@playkit/console/hooks"
import { addFavoriteAction, removeFavoriteAction } from "../_actions"
import {
  type ModelCapability,
  type ModelRow,
  type PlatformDefaultMap,
} from "../_types"

interface Props {
  models: ModelRow[]
  /** Active tab. Used here for fav-toggle scope; models are already filtered. */
  capability: ModelCapability
  selectedModel: string | null
  search: string
  favorites: Set<string>
  platformDefaults: PlatformDefaultMap
  onSelect: (model: ModelRow) => void
  onToggleFavorite: (modelName: string) => void
  onSearch: (value: string) => void
}

export function ModelBrowser({
  models,
  capability: _capability,
  selectedModel,
  search,
  favorites,
  platformDefaults,
  onSelect,
  onToggleFavorite,
  onSearch,
}: Props) {
  const t = useTranslations("dashboard.aiStudio")
  const locale = useLocale()
  const [showMore, setShowMore] = React.useState(false)

  const addFav = useAction(addFavoriteAction, { errorToast: true })
  const removeFav = useAction(removeFavoriteAction, { errorToast: true })

  const platformDefaultModelNames = React.useMemo(
    () => new Set(Object.values(platformDefaults)),
    [platformDefaults],
  )

  const filtered = React.useMemo(() => {
    const lower = search.trim().toLowerCase()
    return models.filter((m) => {
      if (!lower) return true
      return (
        m.modelName.toLowerCase().includes(lower) ||
        (m.series ?? "").toLowerCase().includes(lower) ||
        getLocalizedText(m.description, locale).toLowerCase().includes(lower)
      )
    })
  }, [models, search, locale])

  const { defaults, recommended, more } = React.useMemo(() => {
    const defaults: ModelRow[] = []
    const recommended: ModelRow[] = []
    const more: ModelRow[] = []
    for (const m of filtered) {
      if (m.isDefault) defaults.push(m)
      else if (m.isRecommended) recommended.push(m)
      else more.push(m)
    }
    return { defaults, recommended, more }
  }, [filtered])

  const handleToggleFav = React.useCallback(
    (modelName: string) => {
      onToggleFavorite(modelName)
      if (favorites.has(modelName)) {
        removeFav.run({ modelName })
      } else {
        addFav.run({ modelName })
      }
    },
    [favorites, onToggleFavorite, addFav, removeFav],
  )

  const isSearching = search.trim().length > 0

  const renderItem = (m: ModelRow) => (
    <ModelRowItem
      key={m.id}
      model={m}
      selected={selectedModel === m.modelName}
      isFavorite={favorites.has(m.modelName)}
      isPlatformDefault={platformDefaultModelNames.has(m.modelName)}
      onSelect={() => onSelect(m)}
      onToggleFav={() => handleToggleFav(m.modelName)}
    />
  )

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex h-10 items-center gap-2 border-b px-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("browser.searchPlaceholder")}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            className="h-7 pl-7 text-[12px]"
          />
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="px-2 py-2">
          {filtered.length === 0 && (
            <div className="p-3 text-center text-[12px] text-muted-foreground">
              {t("browser.noResults")}
            </div>
          )}

          {isSearching ? (
            // Flat list while searching
            filtered.map(renderItem)
          ) : (
            <>
              {/* Section: 默认模型 */}
              {defaults.length > 0 && (
                <>
                  <SectionLabel>{t("browser.sectionDefault")}</SectionLabel>
                  {defaults.map(renderItem)}
                </>
              )}

              {/* Section: 推荐模型 */}
              {recommended.length > 0 && (
                <>
                  {defaults.length > 0 && <Divider />}
                  <SectionLabel>{t("browser.sectionRecommended")}</SectionLabel>
                  {recommended.map(renderItem)}
                </>
              )}

              {/* Section: 更多模型 */}
              {more.length > 0 && (
                <>
                  {(defaults.length > 0 || recommended.length > 0) && <Divider />}
                  <button
                    type="button"
                    onClick={() => setShowMore((v) => !v)}
                    className="flex w-full items-center justify-between px-1 py-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <span>{showMore ? t("browser.showLess") : t("browser.showMore")}</span>
                    {showMore ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                  {showMore && more.map(renderItem)}
                </>
              )}
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-1 pb-1 pt-0.5 text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
      {children}
    </div>
  )
}

function Divider() {
  return <div className="my-1.5 border-t" />
}

function ModelRowItem({
  model,
  selected,
  isFavorite,
  isPlatformDefault,
  onSelect,
  onToggleFav,
}: {
  model: ModelRow
  selected: boolean
  isFavorite: boolean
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
          {isPlatformDefault && (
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
