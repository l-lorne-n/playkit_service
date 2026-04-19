"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Coins, Sparkles, Zap, AlertTriangle } from "lucide-react"
import {
  Badge,
  Label,
  ScrollArea,
  Separator,
  Slider,
  Switch,
  Textarea,
  cn,
} from "@playkit/ui"
import { ApplyToChannelButton } from "./apply-to-channel-button"
import { CodeSnippets } from "./code-snippets"
import type {
  ChannelSummary,
  ModelCapability,
  ModelRow,
  MyDefaultMap,
} from "../_types"

interface Props {
  model: ModelRow | null
  capability: ModelCapability
  currentChannelId: string | null
  channels: ChannelSummary[]
  myDefaults: MyDefaultMap
  onDefaultsChanged: (next: MyDefaultMap) => void
  temperature: number
  onTemperatureChange: (value: number) => void
  maxTokens: number
  onMaxTokensChange: (value: number) => void
  stream: boolean
  onStreamChange: (value: boolean) => void
  systemPrompt: string
  onSystemPromptChange: (value: string) => void
  /** Running totals for this session. */
  inputTokens: number
  outputTokens: number
  sampleUserMessage: string
}

export function ParametersPanel({
  model,
  capability,
  currentChannelId,
  channels,
  myDefaults,
  onDefaultsChanged,
  temperature,
  onTemperatureChange,
  maxTokens,
  onMaxTokensChange,
  stream,
  onStreamChange,
  systemPrompt,
  onSystemPromptChange,
  inputTokens,
  outputTokens,
  sampleUserMessage,
}: Props) {
  const t = useTranslations("dashboard.aiStudio.params")

  const appliedKey = currentChannelId ? (`${currentChannelId}:${capability}` as const) : null
  const applied = appliedKey ? myDefaults[appliedKey] : undefined
  const isApplied = !!applied && !!model && applied.modelName === model.modelName

  const inputCost =
    model && model.inputCostUsdPerMtok > 0
      ? (inputTokens / 1_000_000) * model.inputCostUsdPerMtok
      : 0
  const outputCost =
    model && model.outputCostUsdPerMtok > 0
      ? (outputTokens / 1_000_000) * model.outputCostUsdPerMtok
      : 0
  const total = inputCost + outputCost + (model && inputTokens + outputTokens > 0 ? model.usdCostPerCall : 0)

  return (
    <ScrollArea className="h-full">
      <div className="flex flex-col gap-3 p-3">
        {/* Model card */}
        <div className="rounded-md border p-3">
          {model ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 truncate text-[13px] font-semibold">
                    {model.modelName}
                    {model.isRecommended && (
                      <Sparkles className="h-3 w-3 shrink-0 text-primary" />
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {model.series ?? model.provider}
                  </div>
                </div>
                <Badge variant="outline" className="h-5 shrink-0 text-[10px]">
                  {model.modelType}
                </Badge>
              </div>

              {model.description && (
                <p className="mt-2 line-clamp-3 text-[11px] text-muted-foreground">
                  {model.description}
                </p>
              )}

              <div className="mt-2 flex flex-wrap gap-1">
                {model.supportsReasoning && (
                  <Badge variant="secondary" className="h-4 px-1 text-[9px]">
                    {t("flags.reasoning")}
                  </Badge>
                )}
                {model.supportsToolCall && (
                  <Badge variant="secondary" className="h-4 px-1 text-[9px]">
                    {t("flags.tools")}
                  </Badge>
                )}
                {model.supportsStructuredOutput && (
                  <Badge variant="secondary" className="h-4 px-1 text-[9px]">
                    {t("flags.structured")}
                  </Badge>
                )}
                {model.supportsImageInput && (
                  <Badge variant="secondary" className="h-4 px-1 text-[9px]">
                    {t("flags.vision")}
                  </Badge>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
              <AlertTriangle className="h-3 w-3" />
              <span>{t("noModel")}</span>
            </div>
          )}
        </div>

        {/* Parameters */}
        <div className="rounded-md border p-3">
          <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {t("section.parameters")}
          </h4>
          <div className="flex flex-col gap-3">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <Label className="text-[12px]">{t("temperature")}</Label>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {temperature.toFixed(2)}
                </span>
              </div>
              <Slider
                value={[temperature]}
                onValueChange={(v) => onTemperatureChange(v[0] ?? 0)}
                min={0}
                max={2}
                step={0.05}
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <Label className="text-[12px]">{t("maxTokens")}</Label>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {maxTokens}
                </span>
              </div>
              <Slider
                value={[maxTokens]}
                onValueChange={(v) => onMaxTokensChange(v[0] ?? 1024)}
                min={128}
                max={model?.maxOutputTokens ?? 8192}
                step={128}
              />
            </div>

            <div className="flex items-center justify-between">
              <Label className="text-[12px]">{t("stream")}</Label>
              <Switch checked={stream} onCheckedChange={onStreamChange} />
            </div>

            <div>
              <Label className="mb-1 block text-[12px]">{t("systemPrompt")}</Label>
              <Textarea
                value={systemPrompt}
                onChange={(e) => onSystemPromptChange(e.target.value)}
                placeholder={t("systemPlaceholder")}
                className="min-h-[72px] resize-y text-[12px]"
              />
            </div>
          </div>
        </div>

        {/* Cost */}
        <div className="rounded-md border p-3">
          <h4 className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <Coins className="h-3 w-3" />
            {t("section.cost")}
          </h4>
          <div className="flex flex-col gap-1 text-[12px] tabular-nums">
            <CostLine label={t("cost.input")} tokens={inputTokens} usd={inputCost} />
            <CostLine label={t("cost.output")} tokens={outputTokens} usd={outputCost} />
            <Separator className="my-1" />
            <div className="flex items-center justify-between font-semibold">
              <span>{t("cost.total")}</span>
              <span>${total.toFixed(6)}</span>
            </div>
          </div>
        </div>

        {/* Apply to Build */}
        <div className="rounded-md border p-3">
          <h4 className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <Zap className="h-3 w-3" />
            {t("section.apply")}
          </h4>
          <ApplyToChannelButton
            model={model}
            capability={capability}
            currentChannelId={currentChannelId}
            channels={channels}
            isApplied={isApplied}
            onApplied={(info) => {
              if (!appliedKey) return
              const next: MyDefaultMap = { ...myDefaults, [appliedKey]: info }
              onDefaultsChanged(next)
            }}
            onUnapplied={() => {
              if (!appliedKey) return
              const next: MyDefaultMap = { ...myDefaults }
              delete next[appliedKey]
              onDefaultsChanged(next)
            }}
          />
          {!currentChannelId && (
            <p className="mt-2 text-[10px] text-muted-foreground">{t("apply.noChannel")}</p>
          )}
        </div>

        {/* Code */}
        {model && (
          <div className="rounded-md border p-3">
            <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {t("section.code")}
            </h4>
            <CodeSnippets
              modelName={model.modelName}
              temperature={temperature}
              systemPrompt={systemPrompt}
              sampleUserMessage={sampleUserMessage}
              currentChannelId={currentChannelId}
            />
          </div>
        )}
      </div>
    </ScrollArea>
  )
}

function CostLine({ label, tokens, usd }: { label: string; tokens: number; usd: number }) {
  return (
    <div className="flex items-center justify-between text-muted-foreground">
      <span>{label}</span>
      <span className={cn(tokens === 0 && "text-muted-foreground/50")}>
        {tokens.toLocaleString()} tok · ${usd.toFixed(6)}
      </span>
    </div>
  )
}

// `cn` is used above via the `cn` helper.
