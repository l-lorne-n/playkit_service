"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui"
import { GameActivityCharts } from "@/components/game-activity-charts"
import { Badge } from "@playkit/ui"
import { useState } from "react"
import { Check, Copy } from "lucide-react"
import { useTranslations, useLocale } from "next-intl"
import { usePathname } from "next/navigation"
import { SubSectionHeader } from "@playkit/ui"
import { formatDbTimestamp } from "@/lib/date-utils"

interface Game {
  id: string
  name: string
  description?: string | null
  discount_rate?: number
  created_at: string
}

interface GameOverviewProps {
  game: Game
}

export function GameOverview({ game }: GameOverviewProps) {
  const t = useTranslations("dashboard.overview")
  const locale = useLocale()
  const pathname = usePathname()
  const [copied, setCopied] = useState(false)

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(game.id)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (error) {
      console.error('Failed to copy:', error)
    }
  }

  // Helper function to safely convert discount rate to number
  function getDiscountRateAsNumber(discountRate: any): number {
    if (typeof discountRate === "number" && !isNaN(discountRate)) {
      return discountRate
    }
    if (typeof discountRate === "string") {
      const parsed = Number.parseFloat(discountRate)
      if (!isNaN(parsed)) {
        return parsed
      }
    }
    return 1.0 // Default to standard rate
  }

  // Helper function to format discount rate display
  function formatDiscountRate(rate: any): string {
    const numRate = getDiscountRateAsNumber(rate)

    if (numRate === 1.0) {
      return t("standardRate")
    } else if (numRate < 1.0) {
      const discount = ((1 - numRate) * 100).toFixed(0)
      return t("discount", { percent: discount })
    } else {
      const multiplier = numRate.toFixed(1)
      return t("multiplier", { value: multiplier })
    }
  }

  // Helper function to get badge variant based on discount rate
  function getDiscountBadgeVariant(rate: any): "outline" | "secondary" | "destructive" {
    const numRate = getDiscountRateAsNumber(rate)

    if (numRate === 1.0) {
      return "outline"
    } else if (numRate < 1.0) {
      return "secondary" // Green-ish for discounts
    } else {
      return "destructive" // Red for higher rates
    }
  }

  const numericDiscountRate = getDiscountRateAsNumber(game.discount_rate)

  return (
    <div className="space-y-6">
      {/* Game Basic Information and Quick Start Section */}
      <div>
        <SubSectionHeader title={t("gameInfo")} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6">
          {/* Game Info Card - UI Enhanced with hover effects */}
          <Card className="group transition-all duration-200 hover:shadow-lg hover:border-border/80">
            <CardHeader className="pb-3 lg:pb-4">
              <CardTitle className="text-base lg:text-lg font-semibold">
                {game.name}
              </CardTitle>
              <CardDescription className="text-sm lg:text-base">
                {game.description || (locale === 'zh-CN' ? "暂无描述" : "No description")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="bg-fill-tertiary p-3 lg:p-4 border border-border/50">
                  <div className="text-sm space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">{t("gameId")}</span>
                      <button
                        onClick={handleCopyId}
                        className="flex items-center gap-2 font-mono text-xs bg-background px-3 py-1.5 border hover:bg-fill-quaternary transition-all duration-200 cursor-pointer group/btn active:scale-[0.98]"
                        title={t("clickToCopy")}
                      >
                        <code>{game.id}</code>
                        {copied ? (
                          <Check className="h-3 w-3 text-green-600" />
                        ) : (
                          <Copy className="h-3 w-3 text-muted-foreground group-hover/btn:text-foreground transition-colors duration-200" />
                        )}
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground">{t("createdAt")}</span>
                      <span className="font-medium">{formatDbTimestamp(game.created_at, locale === 'zh-CN' ? 'zh-CN' : 'en-US')}</span>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Quick Start Card - UI Enhanced with hover effects */}
          <Card className="group transition-all duration-200 hover:shadow-lg hover:border-border/80">
            <CardHeader className="pb-3 lg:pb-4">
              <CardTitle className="text-base lg:text-lg font-semibold">
                {t("quickStart")}
              </CardTitle>
              <CardDescription className="text-sm lg:text-base">
                {t("quickStartSubtitle")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="bg-fill-tertiary p-3 lg:p-4 border border-border/50">
                  <ol className="text-sm space-y-3">
                    <li className="flex items-start gap-2">
                      <span className="font-semibold text-foreground min-w-[1.5rem]">1.</span>
                      <a
                        href={`${pathname}?view=sdk`}
                        className="text-primary hover:text-primary/80 hover:underline transition-colors duration-200"
                      >
                        {t("step1")}
                      </a>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="font-semibold text-foreground min-w-[1.5rem]">2.</span>
                      <a
                        href="https://docs.playkit.ai"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:text-primary/80 hover:underline transition-colors duration-200"
                      >
                        {t("step2")}
                      </a>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="font-semibold text-foreground min-w-[1.5rem]">3.</span>
                      <span className="text-muted-foreground">{t("step3")}</span>
                    </li>
                  </ol>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Activity Charts Section */}
      <div>
        <SubSectionHeader title={t("activityData")} />
        <GameActivityCharts gameId={game.id} />
      </div>

      {/* Pricing Info - Only show if there's a discount - UI Enhanced */}
      {numericDiscountRate < 1 && (
        <div className="max-w-md">
          <Card className="group transition-all duration-200 hover:shadow-lg hover:border-border/80">
            <CardHeader className="pb-3 lg:pb-4">
              <CardTitle className="text-base lg:text-lg font-semibold flex flex-col lg:flex-row lg:items-center space-y-2 lg:space-y-0 lg:space-x-2">
                <span>{t("billingInfo")}</span>
                <Badge variant={getDiscountBadgeVariant(game.discount_rate)} className="text-xs w-fit">
                  {formatDiscountRate(game.discount_rate)}
                </Badge>
              </CardTitle>
              <CardDescription className="text-sm lg:text-base">
                {t("billingDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="bg-fill-tertiary p-3 lg:p-4 border border-border/50">
                  <div className="text-sm space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">{t("rateMultiplier")}</span>
                      <span className="font-medium">{numericDiscountRate}x</span>
                    </div>
                    <div className="text-xs text-muted-foreground mt-2">
                      {t("discount", { percent: ((1 - numericDiscountRate) * 100).toFixed(0) })}
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
