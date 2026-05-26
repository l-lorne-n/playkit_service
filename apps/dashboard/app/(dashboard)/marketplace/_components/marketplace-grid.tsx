"use client"

import * as React from "react"
import {
  Card,
  CardContent,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui"
import { Bot, Search, Sparkles } from "lucide-react"
import { useTranslations } from "next-intl"
import { ModelCard } from "./model-card"
import { ModelDetailSheet } from "./model-detail-sheet"
import { RequestModelDialog } from "./request-model-dialog"
import type { MarketplaceModel, DefaultModelLite } from "../_types"

type Props = {
  initialModels: MarketplaceModel[]
  defaults: DefaultModelLite[]
}

const TYPE_FILTERS = ["all", "text", "image", "transcription", "3d"] as const

export function MarketplaceGrid({ initialModels, defaults }: Props) {
  const t = useTranslations("dashboard.marketplace")
  const [search, setSearch] = React.useState("")
  const [type, setType] = React.useState<(typeof TYPE_FILTERS)[number]>("all")
  const [series, setSeries] = React.useState<string>("all")
  const [selected, setSelected] = React.useState<MarketplaceModel | null>(null)
  const [sheetOpen, setSheetOpen] = React.useState(false)
  const [requestOpen, setRequestOpen] = React.useState(false)

  const defaultMap = React.useMemo(() => {
    const m = new Map<string, DefaultModelLite>()
    for (const d of defaults) m.set(d.modelName, d)
    return m
  }, [defaults])

  const seriesList = React.useMemo(() => {
    const s = new Set<string>()
    for (const m of initialModels) if (m.series) s.add(m.series)
    return Array.from(s).sort()
  }, [initialModels])

  const filtered = React.useMemo(() => {
    return initialModels.filter((m) => {
      if (type !== "all" && m.modelType !== type) return false
      if (series !== "all" && m.series !== series) return false
      if (!search) return true
      const q = search.toLowerCase()
      return (
        m.modelName.toLowerCase().includes(q) ||
        (m.description ?? "").toLowerCase().includes(q) ||
        (m.series ?? "").toLowerCase().includes(q)
      )
    })
  }, [initialModels, type, series, search])

  const openDetail = (m: MarketplaceModel) => {
    setSelected(m)
    setSheetOpen(true)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("subtitleBrowse")}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => setRequestOpen(true)}
          className="flex items-center gap-2"
        >
          <Sparkles className="h-4 w-4" />
          {t("requestNewModel")}
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={t("searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex gap-2">
          <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder={t("modelType")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("allTypes")}</SelectItem>
              <SelectItem value="text">{t("textModel")}</SelectItem>
              <SelectItem value="image">{t("imageModel")}</SelectItem>
              <SelectItem value="transcription">
                {t("transcriptionModel")}
              </SelectItem>
              <SelectItem value="3d">{t("threeDModel")}</SelectItem>
            </SelectContent>
          </Select>
          {seriesList.length > 0 && (
            <Select value={series} onValueChange={setSeries}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder={t("series")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("allSeries")}</SelectItem>
                {seriesList.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="flex h-64 flex-col items-center justify-center">
            <Bot className="mb-4 h-12 w-12 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">{t("noModels")}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((m) => {
            const def = defaultMap.get(m.modelName) ?? null
            return (
              <ModelCard
                key={m.id}
                model={m}
                isDefault={def !== null}
                virtualName={def?.virtualName ?? null}
                onOpenDetail={openDetail}
              />
            )
          })}
        </div>
      )}

      <ModelDetailSheet
        model={selected}
        isDefault={selected ? defaultMap.has(selected.modelName) : false}
        virtualName={
          selected ? (defaultMap.get(selected.modelName)?.virtualName ?? null) : null
        }
        open={sheetOpen}
        onOpenChange={setSheetOpen}
      />

      <RequestModelDialog open={requestOpen} onOpenChange={setRequestOpen} />
    </div>
  )
}
