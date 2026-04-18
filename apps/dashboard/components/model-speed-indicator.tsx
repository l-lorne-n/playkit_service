"use client"

import { Zap } from "lucide-react"
import { cn } from "@/lib/utils"
import { useTranslations } from "next-intl"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@playkit/ui/tooltip"

interface ModelSpeedIndicatorProps {
  speed?: number | null
  className?: string
  showTooltip?: boolean
}

const SPEED_KEYS = {
  1: "slow",
  2: "slowerThanAvg",
  3: "medium",
  4: "fasterThanAvg",
  5: "fast",
} as const

export function ModelSpeedIndicator({
  speed,
  className,
  showTooltip = true,
}: ModelSpeedIndicatorProps) {
  const t = useTranslations("dashboard.speedIndicator")

  if (!speed || speed < 1 || speed > 5) {
    return null
  }

  const speedKey = SPEED_KEYS[speed as keyof typeof SPEED_KEYS]
  const speedLabel = speedKey ? t(speedKey) : ""

  const content = (
    <div className={cn("flex items-center gap-0.5", className)}>
      {speed === 1 ? (
        <span className="text-sm" role="img" aria-label={t("slow")}>
          🐢
        </span>
      ) : (
        Array.from({ length: speed - 1 }).map((_, i) => (
          <Zap
            key={i}
            className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400"
          />
        ))
      )}
    </div>
  )

  if (!showTooltip) {
    return content
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          {content}
        </TooltipTrigger>
        <TooltipContent>
          <p className="text-xs">{t("speedLabel", { label: speedLabel })}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
