"use client"

import * as React from "react"
import { Send, RotateCcw, Settings2 } from "lucide-react"
import {
  Button,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Slider,
  Textarea,
  cn,
} from "@playkit/ui"
import { useChatClient } from "./sdk-provider"
import { useChat } from "../_lib/stream-to-react"
import type { ModelRow } from "../_types"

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
  const client = useChatClient(model?.modelName ?? null)
  const [systemPrompt, setSystemPrompt] = React.useState("")
  const [temperature, setTemperature] = React.useState(0.7)
  const [maxTokens, setMaxTokens] = React.useState(1024)
  const [input, setInput] = React.useState("")
  const inputRef = React.useRef<HTMLTextAreaElement>(null)
  const scrollRef = React.useRef<HTMLDivElement>(null)

  const { messages, send, isStreaming, error, clear } = useChat(client, {
    systemPrompt: systemPrompt.trim() || undefined,
    temperature,
    maxTokens,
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
            清空
          </Button>
        </div>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="flex flex-col gap-3 p-4">
          {messages.length === 0 && (
            <div className="py-10 text-center text-[12px] text-muted-foreground">
              发送消息开始对话
            </div>
          )}
          {messages.map((m, idx) => (
            <MessageBubble
              key={idx}
              role={m.role === "system" ? "assistant" : (m.role as "user" | "assistant")}
              content={typeof m.content === "string" ? m.content : JSON.stringify(m.content)}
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
          placeholder="输入消息… (Enter 发送，Shift+Enter 换行)"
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
  streaming,
}: {
  role: "user" | "assistant"
  content: string
  streaming: boolean
}) {
  return (
    <div
      className={cn(
        "flex",
        role === "user" ? "justify-end" : "justify-start",
      )}
    >
      <div
        className={cn(
          "max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-[13px] leading-relaxed",
          role === "user"
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-foreground",
        )}
      >
        {content}
        {streaming && content === "" && (
          <span className="text-muted-foreground">…</span>
        )}
        {streaming && content !== "" && (
          <span className="ml-0.5 inline-block h-3 w-1 animate-pulse bg-current align-middle" />
        )}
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
}: {
  temperature: number
  onTemperatureChange: (v: number) => void
  maxTokens: number
  onMaxTokensChange: (v: number) => void
  maxOutputTokens: number
  systemPrompt: string
  onSystemPromptChange: (v: string) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <div id="param-temperature" tabIndex={-1}>
        <div className="mb-1 flex items-center justify-between">
          <Label className="text-[12px]">Temperature</Label>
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
          <Label className="text-[12px]">Max Tokens</Label>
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
        <Label className="mb-1 block text-[12px]">System Prompt</Label>
        <Textarea
          value={systemPrompt}
          onChange={(e) => onSystemPromptChange(e.target.value)}
          placeholder="You are a helpful assistant…"
          className="min-h-[72px] resize-y text-[12px]"
        />
      </div>
    </div>
  )
}
