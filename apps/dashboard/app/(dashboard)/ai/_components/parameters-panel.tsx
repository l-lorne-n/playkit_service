"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Coins, Sparkles, AlertTriangle } from "lucide-react"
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
import type {
  ModelCapability,
  ModelRow,
} from "../_types"

interface Props {
  model: ModelRow | null
  capability: ModelCapability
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
}

export function ParametersPanel({
  model,
  capability,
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
}: Props) {
  const t = useTranslations("dashboard.aiStudio.params")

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

        {/* Parameters — capability-specific */}
        <div className="rounded-md border p-3">
          <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {t("section.parameters")}
          </h4>
          {capability === "text" && (
            <TextParameters
              temperature={temperature}
              onTemperatureChange={onTemperatureChange}
              maxTokens={maxTokens}
              onMaxTokensChange={onMaxTokensChange}
              stream={stream}
              onStreamChange={onStreamChange}
              systemPrompt={systemPrompt}
              onSystemPromptChange={onSystemPromptChange}
              maxOutputTokens={model?.maxOutputTokens ?? 8192}
            />
          )}
          {capability === "image" && <ImageParameters />}
          {capability === "voice" && <VoiceParameters />}
          {capability === "3d" && <ThreeDParameters />}
        </div>

        {/* Cost */}
        <div className="rounded-md border p-3">
          <h4 className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <Coins className="h-3 w-3" />
            {t("section.cost")}
          </h4>
          {capability === "text" ? (
            <div className="flex flex-col gap-1 text-[12px] tabular-nums">
              <CostLine label={t("cost.input")} tokens={inputTokens} usd={inputCost} />
              <CostLine label={t("cost.output")} tokens={outputTokens} usd={outputCost} />
              <Separator className="my-1" />
              <div className="flex items-center justify-between font-semibold">
                <span>{t("cost.total")}</span>
                <span>${total.toFixed(6)}</span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1 text-[12px] tabular-nums">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Per call</span>
                <span>${(model?.usdCostPerCall ?? 0).toFixed(6)}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </ScrollArea>
  )
}

function TextParameters({
  temperature,
  onTemperatureChange,
  maxTokens,
  onMaxTokensChange,
  stream,
  onStreamChange,
  systemPrompt,
  onSystemPromptChange,
  maxOutputTokens,
}: {
  temperature: number
  onTemperatureChange: (v: number) => void
  maxTokens: number
  onMaxTokensChange: (v: number) => void
  stream: boolean
  onStreamChange: (v: boolean) => void
  systemPrompt: string
  onSystemPromptChange: (v: string) => void
  maxOutputTokens: number
}) {
  const t = useTranslations("dashboard.aiStudio.params")
  return (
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
          max={maxOutputTokens}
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
  )
}

function ImageParameters() {
  const [size, setSize] = React.useState("1024x1024")
  const [steps, setSteps] = React.useState(30)
  const [guidance, setGuidance] = React.useState(7.5)

  return (
    <div className="flex flex-col gap-3">
      <div>
        <Label className="mb-1 block text-[12px]">Size</Label>
        <select
          value={size}
          onChange={(e) => setSize(e.target.value)}
          className="h-8 w-full rounded-md border bg-background px-2 text-[12px]"
        >
          <option value="256x256">256 x 256</option>
          <option value="512x512">512 x 512</option>
          <option value="1024x1024">1024 x 1024</option>
          <option value="1024x1792">1024 x 1792</option>
          <option value="1792x1024">1792 x 1024</option>
        </select>
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between">
          <Label className="text-[12px]">Steps</Label>
          <span className="text-[11px] tabular-nums text-muted-foreground">{steps}</span>
        </div>
        <Slider value={[steps]} onValueChange={(v) => setSteps(v[0] ?? 30)} min={1} max={100} step={1} />
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between">
          <Label className="text-[12px]">Guidance Scale</Label>
          <span className="text-[11px] tabular-nums text-muted-foreground">{guidance.toFixed(1)}</span>
        </div>
        <Slider value={[guidance]} onValueChange={(v) => setGuidance(v[0] ?? 7.5)} min={1} max={20} step={0.5} />
      </div>
    </div>
  )
}

function VoiceParameters() {
  const [voice, setVoice] = React.useState("alloy")
  const [speed, setSpeed] = React.useState(1.0)
  const [language, setLanguage] = React.useState("en")

  return (
    <div className="flex flex-col gap-3">
      <div>
        <Label className="mb-1 block text-[12px]">Voice</Label>
        <select
          value={voice}
          onChange={(e) => setVoice(e.target.value)}
          className="h-8 w-full rounded-md border bg-background px-2 text-[12px]"
        >
          <option value="alloy">Alloy</option>
          <option value="echo">Echo</option>
          <option value="fable">Fable</option>
          <option value="onyx">Onyx</option>
          <option value="nova">Nova</option>
          <option value="shimmer">Shimmer</option>
        </select>
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between">
          <Label className="text-[12px]">Speed</Label>
          <span className="text-[11px] tabular-nums text-muted-foreground">{speed.toFixed(1)}x</span>
        </div>
        <Slider value={[speed]} onValueChange={(v) => setSpeed(v[0] ?? 1.0)} min={0.25} max={4.0} step={0.25} />
      </div>
      <div>
        <Label className="mb-1 block text-[12px]">Language</Label>
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          className="h-8 w-full rounded-md border bg-background px-2 text-[12px]"
        >
          <option value="en">English</option>
          <option value="zh">Chinese</option>
          <option value="ja">Japanese</option>
          <option value="ko">Korean</option>
          <option value="es">Spanish</option>
          <option value="fr">French</option>
        </select>
      </div>
    </div>
  )
}

function ThreeDParameters() {
  const [quality, setQuality] = React.useState("standard")
  const [format, setFormat] = React.useState("glb")

  return (
    <div className="flex flex-col gap-3">
      <div>
        <Label className="mb-1 block text-[12px]">Quality</Label>
        <select
          value={quality}
          onChange={(e) => setQuality(e.target.value)}
          className="h-8 w-full rounded-md border bg-background px-2 text-[12px]"
        >
          <option value="draft">Draft</option>
          <option value="standard">Standard</option>
          <option value="high">High</option>
        </select>
      </div>
      <div>
        <Label className="mb-1 block text-[12px]">Output Format</Label>
        <select
          value={format}
          onChange={(e) => setFormat(e.target.value)}
          className="h-8 w-full rounded-md border bg-background px-2 text-[12px]"
        >
          <option value="glb">GLB</option>
          <option value="gltf">glTF</option>
          <option value="fbx">FBX</option>
          <option value="obj">OBJ</option>
        </select>
      </div>
    </div>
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
