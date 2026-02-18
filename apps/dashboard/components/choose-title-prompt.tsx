"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { Input } from "@playkit/ui"
import { Gamepad2, type LucideIcon } from "lucide-react"

interface Title {
  id: string
  name: string
  icon_url?: string | null
  games: Array<{ id: string; name: string }>
}

interface ChooseTitlePromptProps {
  featureName: string
  featureIcon: LucideIcon
  titles: Title[]
  onSelectTitle: (titleId: string) => void
}

export function ChooseTitlePrompt({ featureName, featureIcon: FeatureIcon, titles, onSelectTitle }: ChooseTitlePromptProps) {
  const [search, setSearch] = useState("")
  const t = useTranslations("dashboard.chooseTitlePrompt")

  const filtered = titles.filter(title =>
    title.name.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="flex flex-1 items-center justify-center min-h-[400px]">
      <div className="w-full max-w-md text-center space-y-6">
        {/* Feature Icon */}
        <div className="flex justify-center">
          <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
            <FeatureIcon className="size-5 text-muted-foreground" />
          </div>
        </div>

        {/* Heading */}
        <div>
          <h2 className="text-xl font-semibold">
            {t("continueToFeature", { feature: featureName })}
          </h2>
          <p className="text-muted-foreground mt-1">
            {t("chooseTitleToContinue")}
          </p>
        </div>

        {/* Search + List */}
        <div className="border rounded-lg overflow-hidden text-left">
          <div className="p-3 border-b">
            <Input
              placeholder={t("findTitle")}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="border-0 shadow-none focus-visible:ring-0 px-0"
            />
          </div>
          <div className="max-h-[320px] overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-muted-foreground">
                {t("noResults")}
              </div>
            ) : (
              filtered.map(title => (
                <button
                  key={title.id}
                  onClick={() => onSelectTitle(title.id)}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-accent/50 transition-colors text-left"
                >
                  {title.icon_url ? (
                    <img src={title.icon_url} alt="" className="size-6 rounded" />
                  ) : (
                    <Gamepad2 className="size-5 text-muted-foreground" />
                  )}
                  <span className="font-medium truncate">{title.name}</span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
