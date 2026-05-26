"use client"

import * as React from "react"
import Link from "next/link"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  Badge,
  Button,
  Separator,
} from "@playkit/ui"
import { Copy, Check, FlaskConical, Sparkles } from "lucide-react"
import { useTranslations } from "next-intl"
import { toast } from "sonner"
import { ModelIcon } from "@/components/model-icon"
import { ModelSpeedIndicator } from "@/components/model-speed-indicator"
import type { MarketplaceModel } from "../_types"

type Props = {
  model: MarketplaceModel | null
  isDefault: boolean
  virtualName: string | null
  open: boolean
  onOpenChange: (v: boolean) => void
}

function formatUsd(amount: number, decimals = 6): string {
  if (!Number.isFinite(amount)) return "—"
  return `$${amount.toFixed(decimals)}`
}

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

export function ModelDetailSheet({
  model,
  isDefault,
  virtualName,
  open,
  onOpenChange,
}: Props) {
  const t = useTranslations("dashboard.marketplace")
  const [copied, setCopied] = React.useState(false)

  if (!model) return null

  const handleCopy = async () => {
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
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <div className="flex items-center gap-3">
            <ModelIcon
              modelName={model.modelName}
              icon={model.icon}
              className="h-10 w-10"
            />
            <div className="min-w-0 flex-1">
              <SheetTitle className="truncate text-lg">
                {model.modelName}
              </SheetTitle>
              <SheetDescription className="mt-0.5 flex flex-wrap items-center gap-1">
                <Badge variant="outline" className="text-xs">
                  {typeLabel}
                </Badge>
                {model.series && (
                  <Badge variant="secondary" className="text-xs">
                    {model.series}
                  </Badge>
                )}
                {isDefault && (
                  <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/30 dark:text-amber-300">
                    <Sparkles className="mr-1 h-3 w-3" />
                    {t("defaultBadge")}
                  </Badge>
                )}
                <ModelSpeedIndicator speed={model.speed} />
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="mt-4 space-y-5">
          {model.description && (
            <p className="text-sm text-muted-foreground">{model.description}</p>
          )}

          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("modelNameLabel")}
            </h4>
            <div className="flex items-center gap-2 rounded-md bg-muted/50 px-3 py-2">
              <code className="flex-1 select-all font-mono text-sm">
                {model.modelName}
              </code>
              <button
                onClick={handleCopy}
                className="rounded p-1 hover:bg-background"
                aria-label={t("copyModelName")}
              >
                {copied ? (
                  <Check className="h-4 w-4 text-green-600" />
                ) : (
                  <Copy className="h-4 w-4 text-muted-foreground" />
                )}
              </button>
            </div>
          </div>

          {isDefault && virtualName && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("sdkVirtualName")}
              </h4>
              <code className="block rounded-md bg-muted/50 px-3 py-2 font-mono text-sm">
                {virtualName}
              </code>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("sdkVirtualNameHint")}
              </p>
            </div>
          )}

          <Separator />

          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("pricing")}
            </h4>
            <dl className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">{t("billingMode")}</dt>
                <dd>
                  <Badge variant="outline" className="text-xs">
                    {model.billingMode === "token"
                      ? t("billingToken")
                      : model.billingMode === "call"
                        ? t("billingCall")
                        : model.billingMode === "hybrid"
                          ? t("billingHybrid")
                          : model.billingMode}
                  </Badge>
                </dd>
              </div>
              {model.billingMode !== "token" && (
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">{t("perCallCost")}</dt>
                  <dd className="font-mono">
                    {formatUsd(model.usdPerCall)}/call
                  </dd>
                </div>
              )}
              {model.billingMode !== "call" && (
                <>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">{t("input")}</dt>
                    <dd className="font-mono">
                      {formatUsd(model.inputUsdPerMtok)}/Mtok
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">{t("output")}</dt>
                    <dd className="font-mono">
                      {formatUsd(model.outputUsdPerMtok)}/Mtok
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </div>

          <Link href={studioHref} className="block">
            <Button className="w-full">
              <FlaskConical className="mr-2 h-4 w-4" />
              {t("useInStudio")}
            </Button>
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  )
}
