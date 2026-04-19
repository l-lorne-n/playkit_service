"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { Mic, Upload } from "lucide-react"
import { Button, ScrollArea, Textarea } from "@playkit/ui"
import type { ModelRow } from "../_types"

interface Props {
  model: ModelRow | null
}

/**
 * AI Studio voice (transcription / speech) panel — scaffold only.
 *
 * Voice models route through the same platform template + Build-default
 * mechanism.  The playground triggers are stubbed until the SDK/gateway
 * exposes an AI Studio transcription endpoint.
 */
export function VoicePanel({ model }: Props) {
  const t = useTranslations("dashboard.aiStudio.voice")
  const [text, setText] = React.useState("")

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 items-center border-b px-3 text-[12px] font-medium">
        {model ? model.modelName : t("noModelHeader")}
      </div>
      <ScrollArea className="flex-1">
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
          <Mic className="h-8 w-8 text-muted-foreground" />
          <div className="text-[13px] font-medium">{t("title")}</div>
          <p className="max-w-sm text-[11px] text-muted-foreground">{t("description")}</p>
        </div>
      </ScrollArea>
      <div className="border-t p-3">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("transcriptPlaceholder")}
          className="min-h-[60px] resize-none text-[13px]"
        />
        <div className="mt-2 flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-8 gap-1" disabled>
            <Upload className="h-3 w-3" />
            {t("upload")}
          </Button>
          <Button size="sm" className="ml-auto h-8 gap-1" disabled={!model || !text.trim()} onClick={() => toast(t("wipHint"))}>
            <Mic className="h-3 w-3" />
            {t("synthesize")}
          </Button>
        </div>
        <p className="mt-1 text-[10px] text-muted-foreground">{t("wipHint")}</p>
      </div>
    </div>
  )
}
