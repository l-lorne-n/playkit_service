"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { Cuboid, Sparkles } from "lucide-react"
import { Button, ScrollArea, Textarea } from "@playkit/ui"
import type { ModelRow } from "../_types"

interface Props {
  model: ModelRow | null
}

/**
 * AI Studio 3D generation panel — scaffold only.  Task-based backends (e.g. Tripo)
 * poll asynchronously; we surface a placeholder task card grid here.
 */
export function ThreeDPanel({ model }: Props) {
  const t = useTranslations("dashboard.aiStudio.threeD")
  const [prompt, setPrompt] = React.useState("")

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 items-center border-b px-3 text-[12px] font-medium">
        {model ? model.modelName : t("noModelHeader")}
      </div>
      <ScrollArea className="flex-1">
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
          <Cuboid className="h-8 w-8 text-muted-foreground" />
          <div className="text-[13px] font-medium">{t("title")}</div>
          <p className="max-w-sm text-[11px] text-muted-foreground">{t("description")}</p>
        </div>
      </ScrollArea>
      <div className="border-t p-3">
        <Textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t("promptPlaceholder")}
          className="min-h-[60px] resize-none text-[13px]"
        />
        <div className="mt-2 flex items-center gap-2">
          <Button size="sm" className="ml-auto h-8 gap-1" disabled={!model || !prompt.trim()} onClick={() => toast(t("wipHint"))}>
            <Sparkles className="h-3 w-3" />
            {t("generate")}
          </Button>
        </div>
        <p className="mt-1 text-[10px] text-muted-foreground">{t("wipHint")}</p>
      </div>
    </div>
  )
}
