"use client"

import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Button } from "@playkit/ui"
import { ModelIcon } from "@/components/shared/model-icon"
import { ModelSpeedIndicator } from "@/components/model-speed-indicator"
import { DollarSign, Zap, Check, Copy, FlaskConical, Lock, Unlock, Loader2, ExternalLink } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { useTranslations, useLocale } from "next-intl"
import { getLocalizedText } from "@/lib/i18n-utils"
import type { PlatformModelTemplate } from "@playkit/db"
import { usePriceFormatter } from "@/components/price-display-with-estimate-local-currency"

interface UnlockInfo {
  groupId: string
  requiresUnlock: boolean
  isUnlocked: boolean
  unlockPriceUsd: number | null
  walletCreditUsd: number | null
}

interface ModelMetrics {
  status: string
  latencyP50: number | null
  latencyP95: number | null
  ttftP50: number | null
  ttftP95: number | null
  tokensPerSecP50: number | null
  errorRate: number | null
}

interface ModelDetailSidebarProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  template: PlatformModelTemplate | null
  onTestModel?: (modelName: string, modelType: string) => void
  selectedGameId?: string | null
  unlockInfo?: UnlockInfo | null
  onUnlockPurchase?: (modelName: string) => void
  purchasingModel?: string | null
  metrics?: ModelMetrics
}

export function ModelDetailSidebar({
  open,
  onOpenChange,
  template,
  onTestModel,
  selectedGameId,
  unlockInfo,
  onUnlockPurchase,
  purchasingModel,
  metrics,
}: ModelDetailSidebarProps) {
  const t = useTranslations("dashboard.ai")
  const locale = useLocale()
  const [copiedModel, setCopiedModel] = useState<string | null>(null)
  const formatPrice = usePriceFormatter()

  if (!template) return null

  const copyModelName = (modelName: string) => {
    navigator.clipboard.writeText(modelName)
    setCopiedModel(modelName)
    toast.success(t("modelCopied"))
    setTimeout(() => setCopiedModel(null), 2000)
  }

  const getBillingInfo = (template: PlatformModelTemplate) => {
    let billingMode = t("hybridBilling")

    if (template.billing_mode) {
      switch (template.billing_mode) {
        case "token":
          if (Number(template.input_cost_usd_per_mtok || 0) <= 0 && Number(template.output_cost_usd_per_mtok || 0) > 0) {
            billingMode = t("tokenBillingFreeInput")
          } else if (Number(template.output_cost_usd_per_mtok || 0) <= 0) {
            billingMode = t("tokenBillingFreeOutput")
          } else {
            billingMode = t("tokenBilling")
          }
          break
        case "call":
          billingMode = t("perCallBilling")
          break
        case "hybrid":
          if (Number(template.usd_cost_per_call || 0) <= 0) {
            billingMode = t("hybridBillingFreeCall")
          } else {
            billingMode = t("hybridBilling")
          }
          break
        default:
          billingMode = t("hybridBilling")
      }
    }

    return billingMode
  }

  const handleTestModel = () => {
    if (!selectedGameId) {
      toast.error(t("selectGameFirst"))
      return
    }
    onTestModel?.(template.model_name, template.model_type || 'text')
    onOpenChange(false)
  }

  const localizedDescription = getLocalizedText(template.model_description, locale)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <div className="flex items-start gap-3">
            <ModelIcon
              provider={template.provider}
              modelName={template.model_name}
              icon={template.icon}
              className="h-10 w-10 flex-shrink-0"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <SheetTitle className="text-xl truncate">{template.model_name}</SheetTitle>
                <button
                  onClick={() => copyModelName(template.model_name)}
                  className="flex-shrink-0 p-1.5 hover:bg-gray-100 rounded transition-colors"
                  title={t("copyModelName")}
                >
                  {copiedModel === template.model_name ? (
                    <Check className="h-4 w-4 text-green-500" />
                  ) : (
                    <Copy className="h-4 w-4 text-gray-400 hover:text-gray-600" />
                  )}
                </button>
              </div>
              <div className="flex items-center gap-2 mt-2">
                {template.model_type && (
                  <Badge variant="outline" className="text-xs">
                    {template.model_type === 'text' ? t("text") : t("image")}
                  </Badge>
                )}
                {template.series && (
                  <Badge variant="secondary" className="text-xs">
                    {template.series}
                  </Badge>
                )}
                <ModelSpeedIndicator speed={template.speed} />
                <ModelStatusBadge status={metrics?.status} />
              </div>
            </div>
          </div>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          {/* Model Description */}
          {localizedDescription && (
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">{t("modelDescription")}</h3>
              <p className="text-sm text-gray-600 whitespace-pre-wrap">{localizedDescription}</p>
            </div>
          )}

          {/* Performance Metrics (from PlayStatus) */}
          {metrics && (
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-3">Performance</h3>
              <div className="grid grid-cols-2 gap-3">
                {metrics.ttftP50 != null && (
                  <div className="bg-gray-50 rounded-lg p-3">
                    <div className="text-lg font-semibold">{metrics.ttftP50}ms</div>
                    <div className="text-xs text-gray-500">TTFT (p50)</div>
                  </div>
                )}
                {metrics.ttftP95 != null && (
                  <div className="bg-gray-50 rounded-lg p-3">
                    <div className="text-lg font-semibold">{metrics.ttftP95}ms</div>
                    <div className="text-xs text-gray-500">TTFT (p95)</div>
                  </div>
                )}
                {metrics.tokensPerSecP50 != null && (
                  <div className="bg-gray-50 rounded-lg p-3">
                    <div className="text-lg font-semibold">{metrics.tokensPerSecP50.toFixed(1)}</div>
                    <div className="text-xs text-gray-500">tok/s</div>
                  </div>
                )}
                {metrics.latencyP95 != null && (
                  <div className="bg-gray-50 rounded-lg p-3">
                    <div className="text-lg font-semibold">{metrics.latencyP95}ms</div>
                    <div className="text-xs text-gray-500">Latency (p95)</div>
                  </div>
                )}
                {metrics.errorRate != null && (
                  <div className="bg-gray-50 rounded-lg p-3">
                    <div className="text-lg font-semibold">{((1 - metrics.errorRate) * 100).toFixed(1)}%</div>
                    <div className="text-xs text-gray-500">Success Rate</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Billing Mode */}
          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-3">{t("billingMode")}</h3>
            <Badge variant="outline" className="text-sm">
              {getBillingInfo(template)}
            </Badge>
          </div>

          {/* Cost Details */}
          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-3">{t("costDetails")}</h3>
            <div className={template.billing_enabled
              ? "bg-blue-50 border border-blue-200 rounded-lg p-4"
              : "bg-green-50 border border-green-200 rounded-lg p-4"
            }>
              <div className="flex items-center gap-2 mb-2">
                {template.billing_enabled ? (
                  <DollarSign className="h-4 w-4 text-blue-600" />
                ) : (
                  <Check className="h-4 w-4 text-green-600" />
                )}
                <span className={`font-semibold text-sm ${template.billing_enabled ? "text-blue-800" : "text-green-800"}`}>
                  {template.billing_enabled ? t("costDetails") : t("platformFree")}
                </span>
              </div>

              {template.billing_enabled ? (
                <div className="text-sm text-blue-700 space-y-2">
                  {/* Per-call cost */}
                  {template.billing_mode !== 'token' && Number(template.usd_cost_per_call || 0) > 0 && (
                    <div>
                      <span className="text-gray-600">{t("perCallCost")}: </span>
                      <span className="font-semibold">{formatPrice(Number(template.usd_cost_per_call), 4)}</span>
                    </div>
                  )}

                  {/* Token costs */}
                  {template.billing_mode !== 'call' && (
                    <>
                      {Number(template.input_cost_usd_per_mtok || 0) > 0 && (
                        <div>
                          <span className="text-gray-600">{t("inputTokenCost")}: </span>
                          <span className="font-semibold">{formatPrice(Number(template.input_cost_usd_per_mtok), 4)}/M</span>
                        </div>
                      )}
                      {Number(template.output_cost_usd_per_mtok || 0) > 0 && (
                        <div>
                          <span className="text-gray-600">{t("outputTokenCost")}: </span>
                          <span className="font-semibold">{formatPrice(Number(template.output_cost_usd_per_mtok), 4)}/M</span>
                        </div>
                      )}
                    </>
                  )}

                  {/* All costs are zero */}
                  {Number(template.usd_cost_per_call || 0) === 0 &&
                   Number(template.input_cost_usd_per_mtok || 0) === 0 &&
                   Number(template.output_cost_usd_per_mtok || 0) === 0 && (
                    <div className="text-green-600 font-semibold">
                      {t("free")}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-sm text-green-700">
                  {t("platformFreeDescription")}
                </div>
              )}
            </div>
          </div>

          {/* Unlock Status & Actions */}
          <div className="pt-4 border-t space-y-3">
            {/* Unlock required notice */}
            {unlockInfo?.requiresUnlock && !unlockInfo?.isUnlocked && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 font-medium mb-2">
                  <Lock className="h-4 w-4" />
                  需要解锁
                </div>
                <div className="text-sm text-amber-600 dark:text-amber-500 space-y-1">
                  <div className="flex justify-between">
                    <span>解锁价格：</span>
                    <span className="font-bold">${unlockInfo.unlockPriceUsd?.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-green-600">
                    <span>钱包返还 (80%)：</span>
                    <span className="font-bold">+${unlockInfo.walletCreditUsd?.toFixed(2)}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Unlock button or Test button */}
            {unlockInfo?.requiresUnlock && !unlockInfo?.isUnlocked ? (
              <Button
                className="w-full bg-amber-500 hover:bg-amber-600 text-white"
                onClick={() => onUnlockPurchase?.(template.model_name)}
                disabled={purchasingModel === template.model_name}
              >
                {purchasingModel === template.model_name ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    处理中...
                  </>
                ) : (
                  <>
                    <ExternalLink className="mr-2 h-4 w-4" />
                    前往支付解锁
                  </>
                )}
              </Button>
            ) : (
              <Button
                className="w-full"
                onClick={handleTestModel}
                disabled={!selectedGameId}
              >
                <FlaskConical className="mr-2 h-4 w-4" />
                {t("testModel")}
              </Button>
            )}
            
            {!selectedGameId && (
              <p className="text-xs text-gray-500 text-center">
                {t("selectGameFirst")}
              </p>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function ModelStatusBadge({ status }: { status?: string }) {
  if (!status || status === "operational") {
    return (
      <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">
        <span className="h-1.5 w-1.5 rounded-full bg-green-500 mr-1" />
        Operational
      </Badge>
    )
  }
  if (status === "degraded") {
    return (
      <Badge variant="outline" className="text-xs bg-yellow-50 text-yellow-700 border-yellow-200">
        <span className="h-1.5 w-1.5 rounded-full bg-yellow-500 mr-1" />
        Degraded
      </Badge>
    )
  }
  if (status === "down") {
    return (
      <Badge variant="outline" className="text-xs bg-red-50 text-red-700 border-red-200">
        <span className="h-1.5 w-1.5 rounded-full bg-red-500 mr-1" />
        Down
      </Badge>
    )
  }
  return (
    <Badge variant="outline" className="text-xs">
      <span className="h-1.5 w-1.5 rounded-full bg-gray-400 mr-1" />
      Unknown
    </Badge>
  )
}
