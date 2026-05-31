"use client"

import * as React from "react"
import { FlaskConical, ChevronLeft, Copy, Check } from "lucide-react"
import { useLocale } from "next-intl"
import { Badge, Button, cn } from "@playkit/ui"
import { getLocalizedText } from "@/lib/i18n-utils"
import type { ModelRow } from "../_types"

interface Props {
  model: ModelRow | null
  /** Only the standalone (full) layout renders the CTA. */
  onTryInPlayground?: () => void
  onBack?: () => void
  /**
   * Inline mode: render just the detail content (no full height, no bottom
   * CTA) so it can stack above an inline Playground in the merged pane.
   */
  inline?: boolean
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`
  return n.toString()
}

function formatUsd(n: number): string {
  if (n <= 0) return "$0"
  // Catalog pricing columns are NUMERIC(10,8) — eight decimal places is the
  // schema's smallest representable unit. Display all stored precision, trim
  // trailing zeros, but pad to at least two decimals so plain dollar amounts
  // still read as currency.
  //   10        -> "$10.00"
  //   10.5      -> "$10.50"
  //   0.5       -> "$0.50"
  //   0.003     -> "$0.003"      (flux-schnell, gpt-5)
  //   0.00142857 -> "$0.00142857" (whisper-large)
  const trimmed = n
    .toFixed(8)
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "")
  if (!trimmed.includes(".")) return `$${trimmed}.00`
  const fracLen = trimmed.split(".")[1].length
  return fracLen === 1 ? `$${trimmed}0` : `$${trimmed}`
}

export function ModelDetailPanel({ model, onTryInPlayground, onBack, inline = false }: Props) {
  const locale = useLocale()
  const [copied, setCopied] = React.useState(false)
  const copyModelId = React.useCallback((id: string) => {
    void navigator.clipboard?.writeText(id)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }, [])
  if (!model) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <p className="text-sm text-muted-foreground">← 从左侧选择一个模型查看详情</p>
      </div>
    )
  }

  // Description is stored as an i18n JSON string ({"zh-CN":…,"en":…,"zh-TW":…});
  // getLocalizedText picks the active locale (and passes plain strings through).
  const description = getLocalizedText(model.description, locale)

  const specs: { label: string; value: React.ReactNode }[] = []

  if (model.contextWindow) {
    specs.push({ label: "上下文窗口", value: `${formatTokens(model.contextWindow)} tokens` })
  }
  if (model.maxOutputTokens) {
    specs.push({ label: "最大输出", value: `${formatTokens(model.maxOutputTokens)} tokens` })
  }
  if (model.inputCostUsdPerMtok > 0) {
    specs.push({ label: "输入计费", value: `${formatUsd(model.inputCostUsdPerMtok)} / M tokens` })
  }
  if (model.outputCostUsdPerMtok > 0) {
    specs.push({ label: "输出计费", value: `${formatUsd(model.outputCostUsdPerMtok)} / M tokens` })
  }
  if (model.usdCostPerCall > 0 && model.inputCostUsdPerMtok === 0 && model.outputCostUsdPerMtok === 0) {
    specs.push({ label: "每次调用", value: `${formatUsd(model.usdCostPerCall)} / 次` })
  }
  if (model.speed) {
    specs.push({
      label: "速度",
      value: (
        <span className="flex gap-0.5">
          {Array.from({ length: 5 }, (_, i) => (
            <span
              key={i}
              className={cn(
                "inline-block h-2 w-2 rounded-full",
                i < (model.speed ?? 0) ? "bg-primary" : "bg-muted-foreground/20",
              )}
            />
          ))}
        </span>
      ),
    })
  }

  const capabilities: string[] = []
  if (model.supportsReasoning) capabilities.push("推理")
  if (model.supportsToolCall) capabilities.push("工具调用")
  if (model.supportsStructuredOutput) capabilities.push("结构化输出")
  if (model.supportsImageInput) {
    capabilities.push(model.maxInputImages ? `图像输入 (max ${model.maxInputImages})` : "图像输入")
  }

  const backBtn = onBack ? (
    <button
      type="button"
      onClick={onBack}
      className="flex shrink-0 items-center gap-1 border-b px-3 py-2 text-[12px] text-muted-foreground transition-colors hover:text-foreground"
    >
      <ChevronLeft className="h-3.5 w-3.5" />
      返回模型列表
    </button>
  ) : null

  const content = (
    <div className="space-y-5 p-5">
      {/* Header */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-semibold leading-tight">{model.modelName}</h1>
              <button
                type="button"
                onClick={() => copyModelId(model.modelName)}
                title="复制模型 ID"
                aria-label="复制模型 ID"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
              {model.isRecommended && (
                <Badge className="shrink-0 text-[10px]">推荐</Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" className="text-[11px]">{model.provider}</Badge>
              {model.series && (
                <Badge variant="secondary" className="text-[11px]">{model.series}</Badge>
              )}
              <Badge variant="outline" className="text-[11px]">{model.modelType}</Badge>
            </div>
            {description && (
              <p className="text-[12px] leading-relaxed text-muted-foreground">
                {description}
              </p>
            )}
          </div>

          {/* Specs */}
          {specs.length > 0 && (
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                规格参数
              </p>
              <div className="divide-y rounded-lg border">
                {specs.map(({ label, value }) => (
                  <div key={label} className="flex items-center justify-between px-3 py-2">
                    <span className="text-[12px] text-muted-foreground">{label}</span>
                    <span className="text-[12px] font-medium">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Capability flags */}
          {capabilities.length > 0 && (
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                能力支持
              </p>
              <div className="flex flex-wrap gap-1.5">
                {capabilities.map((cap) => (
                  <Badge key={cap} variant="secondary" className="text-[11px]">
                    {cap}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
  )

  if (inline) {
    return (
      <div className="flex flex-col">
        {backBtn}
        {content}
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      {backBtn}
      <div className="min-h-0 flex-1 overflow-y-auto">{content}</div>
      {onTryInPlayground && (
        <div className="shrink-0 border-t p-4">
          <Button className="w-full gap-2" onClick={onTryInPlayground}>
            <FlaskConical className="h-4 w-4" />
            在 Playground 中测试
          </Button>
        </div>
      )}
    </div>
  )
}
