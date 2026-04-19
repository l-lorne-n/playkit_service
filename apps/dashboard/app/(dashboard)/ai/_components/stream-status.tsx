"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Square, Zap } from "lucide-react"
import { Button, cn } from "@playkit/ui"

interface Props {
  isStreaming: boolean
  tokensPerSecond: number | null
  outputTokens: number
  costUsd: number
  onStop: () => void
}

export function StreamStatus({
  isStreaming,
  tokensPerSecond,
  outputTokens,
  costUsd,
  onStop,
}: Props) {
  const t = useTranslations("dashboard.aiStudio.stream")
  if (!isStreaming && outputTokens === 0) return null
  return (
    <div className="flex items-center gap-3 border-t px-3 py-1.5 text-[11px] tabular-nums">
      <div className={cn("flex items-center gap-1", isStreaming && "text-emerald-600")}>
        <Zap className={cn("h-3 w-3", isStreaming && "animate-pulse")} />
        <span>
          {tokensPerSecond != null ? `${tokensPerSecond.toFixed(1)} tok/s` : t("idle")}
        </span>
      </div>
      <div className="text-muted-foreground">
        {outputTokens.toLocaleString()} tok
      </div>
      <div className="text-muted-foreground">
        ${costUsd.toFixed(6)}
      </div>
      {isStreaming && (
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto h-5 gap-1 px-2 text-[10px]"
          onClick={onStop}
        >
          <Square className="h-3 w-3" />
          {t("stop")}
        </Button>
      )}
    </div>
  )
}
