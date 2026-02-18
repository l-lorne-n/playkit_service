"use client"

import { Zap } from "lucide-react"
import { cn } from "@/lib/utils"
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

/**
 * 显示模型速度指示器
 * - 速度为 1 时显示乌龟图标
 * - 速度为 2-5 时显示对应数量的闪电图标
 * - 未设置速度时不显示
 */
export function ModelSpeedIndicator({
  speed,
  className,
  showTooltip = true,
}: ModelSpeedIndicatorProps) {
  // 如果没有设置速度，不显示任何内容
  if (!speed || speed < 1 || speed > 5) {
    return null
  }

  const getSpeedLabel = (speed: number) => {
    switch (speed) {
      case 1:
        return "慢速"
      case 2:
        return "较慢"
      case 3:
        return "中等"
      case 4:
        return "较快"
      case 5:
        return "快速"
      default:
        return ""
    }
  }

  const content = (
    <div className={cn("flex items-center gap-0.5", className)}>
      {speed === 1 ? (
        // 速度为1时显示乌龟
        <span className="text-sm" role="img" aria-label="慢速">
          🐢
        </span>
      ) : (
        // 速度为2-5时显示对应数量的闪电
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
          <p className="text-xs">速度: {getSpeedLabel(speed)}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
