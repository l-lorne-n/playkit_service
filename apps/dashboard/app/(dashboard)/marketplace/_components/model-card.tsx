"use client"

import * as React from "react"
import { Card, CardContent, CardHeader, CardTitle, Badge, Button, cn } from "@playkit/ui"
import { Copy, Check, Sparkles, FlaskConical } from "lucide-react"
import { useTranslations } from "next-intl"
import { ModelIcon } from "@/components/model-icon"
import { ModelSpeedIndicator } from "@/components/model-speed-indicator"
import { toast } from "sonner"
import Link from "next/link"
import type { MarketplaceModel } from "../_types"

type Props = {
  model: MarketplaceModel
  isDefault: boolean
  virtualName: string | null
  onOpenDetail: (m: MarketplaceModel) => void
}

function formatUsd(amount: number, decimals = 4): string {
  if (!Number.isFinite(amount)) return "—"
  return `$${amount.toFixed(decimals)}`
}

/**
 * Map capability slugs from the marketplace model to the AI Studio's
 * `?capability=` param. The studio reads "text" | "image" | "voice" | "3d";
 * transcription belongs to the voice capability.
 */
function capabilityFor(modelType: MarketplaceModel["modelType"]): string {
  switch (modelType) {
    case "transcription":
      return "voice"
    case "3d":
      return "3d"
    case "image":
      return "image"
    case "text":
      return "text"
    default:
      return "text"
  }
}

export function ModelCard({ model, isDefault, virtualName, onOpenDetail }: Props) {
  const t = useTranslations("dashboard.marketplace")
  const [copied, setCopied] = React.useState(false)

  const copyModelName = async (e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(model.modelName)
      setCopied(true)
      toast.success(t("modelNameCopied"))
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Failed to copy")
    }
  }

  const studioHref = `/ai?capability=${encodeURIComponent(
    capabilityFor(model.modelType),
  )}&model=${encodeURIComponent(model.modelName)}`

  const typeLabel =
    model.modelType === "text"
      ? t("badgeText")
      : model.modelType === "image"
        ? t("badgeImage")
        : model.modelType === "transcription"
          ? t("badgeTranscription")
          : model.modelType === "3d"
            ? t("badge3d")
            : model.modelType

  return (
    <Card
      className={cn(
        "relative h-full cursor-pointer overflow-hidden transition-shadow hover:shadow-md",
        isDefault && "border-2 border-amber-300/60 dark:border-amber-400/30",
      )}
      onClick={() => onOpenDetail(model)}
    >
      {isDefault && (
        <div className="absolute left-0 right-0 top-0 h-1 bg-gradient-to-r from-yellow-400 via-orange-400 to-yellow-400" />
      )}

      <CardHeader className="pb-3">
        <div className="flex items-start gap-2">
          <ModelIcon
            modelName={model.modelName}
            icon={model.icon}
            className="h-8 w-8"
          />
          <div className="min-w-0 flex-1 pr-16">
            <div className="flex items-center gap-1">
              <CardTitle className="truncate text-base">{model.modelName}</CardTitle>
              <button
                onClick={copyModelName}
                className="flex-shrink-0 rounded p-1 transition-colors hover:bg-muted"
                aria-label={t("copyModelName")}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-green-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                )}
              </button>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {model.series && (
                <Badge variant="secondary" className="text-[10px]">
                  {model.series}
                </Badge>
              )}
              <ModelSpeedIndicator speed={model.speed} />
            </div>
            {isDefault && virtualName && (
              <div className="mt-1 text-xs text-muted-foreground">
                SDK:{" "}
                <code className="rounded bg-muted px-1 font-mono">
                  {virtualName}
                </code>
              </div>
            )}
          </div>
        </div>

        <div className="absolute right-2 top-2 z-10">
          <Badge
            variant="outline"
            className={cn(
              "text-xs",
              isDefault &&
                "border-amber-300 bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
            )}
          >
            {isDefault && <Sparkles className="mr-1 inline h-3 w-3" />}
            {typeLabel}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col">
        {model.description && (
          <p className="mb-3 line-clamp-2 text-sm text-muted-foreground">
            {model.description}
          </p>
        )}

        <div className="flex-1 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{t("billingMode")}</span>
            <Badge variant="outline" className="text-[10px]">
              {model.billingMode === "token"
                ? t("billingToken")
                : model.billingMode === "call"
                  ? t("billingCall")
                  : model.billingMode === "hybrid"
                    ? t("billingHybrid")
                    : model.billingMode}
            </Badge>
          </div>

          {model.billingMode !== "token" && (
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{t("perCallCost")}</span>
              <span className="font-mono">{formatUsd(model.usdPerCall)}/call</span>
            </div>
          )}

          {model.billingMode !== "call" && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">{t("input")}</span>
                <span className="font-mono">
                  {formatUsd(model.inputUsdPerMtok)}/Mtok
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">{t("output")}</span>
                <span className="font-mono">
                  {formatUsd(model.outputUsdPerMtok)}/Mtok
                </span>
              </div>
            </>
          )}
        </div>

        <Link
          href={studioHref}
          className="mt-4 block"
          onClick={(e) => e.stopPropagation()}
        >
          <Button variant="outline" className="w-full">
            <FlaskConical className="mr-2 h-4 w-4" />
            {t("useInStudio")}
          </Button>
        </Link>
      </CardContent>
    </Card>
  )
}
