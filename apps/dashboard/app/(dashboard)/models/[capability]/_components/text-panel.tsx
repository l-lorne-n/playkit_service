"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Send, RotateCcw, Settings2 } from "lucide-react"
import {
  Button,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Slider,
  Textarea,
  cn,
} from "@playkit/ui"
import { useChatClient } from "./sdk-provider"
import { useChat, type Effort } from "../_lib/stream-to-react"
import type { ModelRow } from "../_types"

const EFFORT_LEVELS: Effort[] = ["minimal", "low", "medium", "high", "max"]

interface Props {
  model: ModelRow | null
}

/**
 * Text generation panel.
 *
 * Dog-foods the JS SDK: `useChatClient(modelName)` returns a `ChatClient`
 * exactly as `new PlayKitSDK(...).createChatClient(modelName)` would. Streaming
 * goes through `useChat`, which bridges SDK's onChunk callback into React state.
 */
export function TextPanel({ model }: Props) {
  const t = useTranslations("dashboard.models.playground")
  const client = useChatClient(model?.modelName ?? null)
  const [systemPrompt, setSystemPrompt] = React.useState("")
  const [temperature, setTemperature] = React.useState(0.7)
  const [maxTokens, setMaxTokens] = React.useState(1024)
  // "off" = no thinking; otherwise the reasoning effort to request.
  const [effort, setEffort] = React.useState<Effort | "off">("off")
  const [input, setInput] = React.useState("")
  const inputRef = React.useRef<HTMLTextAreaElement>(null)
  const scrollRef = React.useRef<HTMLDivElement>(null)

  const supportsReasoning = model?.supportsReasoning ?? false

  const { messages, send, isStreaming, error, clear } = useChat(client, {
    systemPrompt: systemPrompt.trim() || undefined,
    temperature,
    maxTokens,
    // Pass "off" through so the API force-disables thinking (thinkingBudget 0);
    // omitting it would let the API apply its default (weakest) effort instead.
    effort: supportsReasoning ? effort : undefined,
  })

  // Auto-scroll to bottom when new content streams in.
  React.useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages])

  const onSend = React.useCallback(() => {
    if (!input.trim() || isStreaming || !client) return
    const text = input
    setInput("")
    void send(text)
    requestAnimationFrame(() => inputRef.current?.focus())
  }, [input, isStreaming, client, send])

  if (!model) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted-foreground">
        从左侧选择一个文本模型开始
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center justify-between border-b px-3">
        <div className="flex items-center gap-2">
          <span className="text-[12px] font-medium">{model.modelName}</span>
          {model.series && (
            <span className="text-[11px] text-muted-foreground">
              {model.series}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-[11px]">
                <Settings2 className="h-3 w-3" />
                参数
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80">
              <ParameterControls
                temperature={temperature}
                onTemperatureChange={setTemperature}
                maxTokens={maxTokens}
                onMaxTokensChange={setMaxTokens}
                maxOutputTokens={model.maxOutputTokens ?? 8192}
                systemPrompt={systemPrompt}
                onSystemPromptChange={setSystemPrompt}
                supportsReasoning={supportsReasoning}
                effort={effort}
                onEffortChange={setEffort}
              />
            </PopoverContent>
          </Popover>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-[11px]"
            onClick={clear}
            disabled={messages.length === 0 || isStreaming}
          >
            <RotateCcw className="h-3 w-3" />
            {t("clear")}
          </Button>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="flex flex-col gap-3 p-4">
          {messages.length === 0 && (
            <div className="py-10 text-center text-[12px] text-muted-foreground">
              {t("emptyState")}
            </div>
          )}
          {messages.map((m, idx) => (
            <MessageBubble
              key={idx}
              role={m.role === "system" ? "assistant" : (m.role as "user" | "assistant")}
              content={typeof m.content === "string" ? m.content : JSON.stringify(m.content)}
              reasoning={m.reasoning}
              streaming={isStreaming && idx === messages.length - 1 && m.role === "assistant"}
            />
          ))}
          {error && (
            <div className="rounded-md border border-destructive bg-destructive/10 p-3 text-[12px] text-destructive">
              {error.message}
            </div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-end gap-2 border-t p-3">
        <Textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault()
              onSend()
            }
          }}
          placeholder={t("inputPlaceholder")}
          className="min-h-[44px] flex-1 resize-none text-[13px]"
          rows={2}
          disabled={isStreaming}
        />
        <Button
          onClick={onSend}
          disabled={!input.trim() || isStreaming || !client}
          size="icon"
          className="h-9 w-9 shrink-0"
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

function MessageBubble({
  role,
  content,
  reasoning,
  streaming,
}: {
  role: "user" | "assistant"
  content: string
  reasoning?: string
  streaming: boolean
}) {
  const t = useTranslations("dashboard.models.playground")
  return (
    <div
      className={cn(
        "flex",
        role === "user" ? "justify-end" : "justify-start",
      )}
    >
      <div className="flex max-w-[85%] flex-col gap-1.5">
        {/* Reasoning / thinking — collapsible, shown above the answer. Open by
            default so it streams live; the user can fold it away. */}
        {role === "assistant" && reasoning ? (
          <details
            open
            className="rounded-lg border border-dashed border-muted-foreground/30 bg-muted/40 px-3 py-2 text-[12px] text-muted-foreground"
          >
            <summary className="cursor-pointer select-none text-[11px] font-medium">
              {t("reasoningLabel")}
            </summary>
            <div className="mt-1.5 whitespace-pre-wrap leading-relaxed">
              {reasoning}
            </div>
          </details>
        ) : null}
        <div
          className={cn(
            "whitespace-pre-wrap rounded-lg px-3 py-2 text-[13px] leading-relaxed",
            role === "user"
              ? "self-end bg-primary text-primary-foreground"
              : "self-start bg-muted text-foreground",
          )}
        >
          {content}
          {streaming && content === "" && (
            <span className="text-muted-foreground">
              {reasoning ? t("thinking") : "…"}
            </span>
          )}
          {streaming && content !== "" && (
            <span className="ml-0.5 inline-block h-3 w-1 animate-pulse bg-current align-middle" />
          )}
        </div>
      </div>
    </div>
  )
}

function ParameterControls({
  temperature,
  onTemperatureChange,
  maxTokens,
  onMaxTokensChange,
  maxOutputTokens,
  systemPrompt,
  onSystemPromptChange,
  supportsReasoning,
  effort,
  onEffortChange,
}: {
  temperature: number
  onTemperatureChange: (v: number) => void
  maxTokens: number
  onMaxTokensChange: (v: number) => void
  maxOutputTokens: number
  systemPrompt: string
  onSystemPromptChange: (v: string) => void
  supportsReasoning: boolean
  effort: Effort | "off"
  onEffortChange: (v: Effort | "off") => void
}) {
  const t = useTranslations("dashboard.models.playground")
  return (
    <div className="flex flex-col gap-3">
      {/* Reasoning effort — only for thinking-capable models. */}
      {supportsReasoning ? (
        <div id="param-effort" tabIndex={-1}>
          <Label className="mb-1 block text-[12px]">{t("effortLabel")}</Label>
          <Select
            value={effort}
            onValueChange={(v) => onEffortChange(v as Effort | "off")}
          >
            <SelectTrigger className="h-8 text-[12px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="off">{t("effortOff")}</SelectItem>
              {EFFORT_LEVELS.map((lvl) => (
                <SelectItem key={lvl} value={lvl}>
                  {lvl === "minimal" ? (
                    <span className="flex items-center gap-1">
                      minimal
                      <span
                        className="inline-flex h-3.5 w-3.5 cursor-help items-center justify-center rounded-full border text-[9px] leading-none text-muted-foreground"
                        title={t("effortMinimalHint")}
                      >
                        ?
                      </span>
                    </span>
                  ) : (
                    lvl
                  )}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      <div id="param-temperature" tabIndex={-1}>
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
      <div id="param-max-tokens" tabIndex={-1}>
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
      <div id="param-system-prompt" tabIndex={-1}>
        <Label className="mb-1 block text-[12px]">{t("systemPrompt")}</Label>
        <Textarea
          value={systemPrompt}
          onChange={(e) => onSystemPromptChange(e.target.value)}
          placeholder={t("systemPromptPlaceholder")}
          className="min-h-[72px] resize-y text-[12px]"
        />
      </div>
    </div>
  )
}
