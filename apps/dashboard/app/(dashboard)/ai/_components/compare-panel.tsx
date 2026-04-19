"use client"

import * as React from "react"
import { useChat } from "@ai-sdk/react"
import { DefaultChatTransport, type UIMessage } from "ai"
import { useTranslations } from "next-intl"
import { Bot, Plus, Send, Trash2, X } from "lucide-react"
import {
  Button,
  ScrollArea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  cn,
} from "@playkit/ui"
import { MAX_COMPARE_MODELS, type ModelRow } from "../_types"

interface Props {
  primaryModel: ModelRow | null
  allTextModels: ModelRow[]
  temperature: number
  maxTokens: number
  systemPrompt: string
}

function messageText(m: UIMessage): string {
  const parts = (m as unknown as { parts?: Array<Record<string, unknown>> }).parts
  if (!Array.isArray(parts)) return ""
  return parts
    .map((p) => (typeof p.text === "string" ? (p.text as string) : ""))
    .join("")
}

function ComparisonColumn({
  model,
  temperature,
  maxTokens,
  systemPrompt,
  externalMessages,
  onRemove,
  canRemove,
  runSignal,
}: {
  model: ModelRow | null
  temperature: number
  maxTokens: number
  systemPrompt: string
  externalMessages: string[]
  onRemove: () => void
  canRemove: boolean
  runSignal: number
}) {
  const t = useTranslations("dashboard.aiStudio.compare")
  const transport = React.useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/ai/chat",
        prepareSendMessagesRequest: ({ messages, body }) => ({
          body: {
            ...body,
            messages,
            modelName: model?.modelName,
            temperature,
            maxTokens,
            systemPrompt: systemPrompt.trim() || undefined,
          },
        }),
      }),
    [model?.modelName, temperature, maxTokens, systemPrompt],
  )

  const chat = useChat({ transport })

  // Run on signal: send the latest external user message.
  React.useEffect(() => {
    if (runSignal === 0) return
    const last = externalMessages.at(-1)
    if (!last || !model) return
    chat.sendMessage({ text: last })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runSignal])

  return (
    <div className="flex min-w-0 flex-1 flex-col border-l first:border-l-0">
      <div className="flex h-10 items-center justify-between border-b px-3">
        <div className="truncate text-[12px] font-medium">
          {model?.modelName ?? t("noModel")}
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={() => chat.setMessages([])}
            disabled={chat.messages.length === 0}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
          {canRemove && (
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onRemove}>
              <X className="h-3 w-3" />
            </Button>
          )}
        </div>
      </div>
      <ScrollArea className="flex-1">
        <div className="flex flex-col gap-2 p-3">
          {chat.messages.length === 0 && (
            <div className="py-8 text-center text-[11px] text-muted-foreground">
              {t("empty")}
            </div>
          )}
          {chat.messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                "whitespace-pre-wrap rounded-md px-2 py-1.5 text-[12px]",
                m.role === "user" ? "bg-primary/10" : "bg-muted",
              )}
            >
              <div className="mb-0.5 text-[9px] uppercase tracking-wide text-muted-foreground">
                {m.role}
              </div>
              {messageText(m) || <span className="opacity-60">…</span>}
            </div>
          ))}
          {chat.error && (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-[11px] text-destructive">
              {chat.error.message}
            </div>
          )}
        </div>
      </ScrollArea>
      <div className="border-t px-3 py-1.5 text-[10px] tabular-nums text-muted-foreground">
        {chat.status === "streaming" || chat.status === "submitted"
          ? t("streaming")
          : `${chat.messages.filter((m) => m.role === "assistant").length} resp`}
      </div>
    </div>
  )
}

export function ComparePanel({
  primaryModel,
  allTextModels,
  temperature,
  maxTokens,
  systemPrompt,
}: Props) {
  const t = useTranslations("dashboard.aiStudio.compare")

  const columnIdCounter = React.useRef(2)
  const [columns, setColumns] = React.useState<{ key: string; model: ModelRow | null }[]>([
    { key: "col-0", model: primaryModel },
    { key: "col-1", model: allTextModels.find((m) => m.modelName !== primaryModel?.modelName) ?? null },
  ])
  const [input, setInput] = React.useState("")
  const [messages, setMessages] = React.useState<string[]>([])
  const [runSignal, setRunSignal] = React.useState(0)

  // If primary changes, replace slot 0.
  React.useEffect(() => {
    setColumns((prev) => {
      const next = [...prev]
      next[0] = { ...next[0], model: primaryModel }
      return next
    })
  }, [primaryModel])

  const addColumn = () => {
    if (columns.length >= MAX_COMPARE_MODELS) return
    const used = new Set(columns.map((c) => c.model?.modelName).filter(Boolean) as string[])
    const next = allTextModels.find((m) => !used.has(m.modelName)) ?? null
    const key = `col-${columnIdCounter.current++}`
    setColumns((prev) => [...prev, { key, model: next }])
  }

  const removeColumn = (idx: number) => {
    setColumns((prev) => prev.filter((_, i) => i !== idx))
  }

  const updateColumn = (idx: number, modelName: string) => {
    const model = allTextModels.find((m) => m.modelName === modelName) ?? null
    setColumns((prev) => {
      const next = [...prev]
      next[idx] = { ...next[idx], model }
      return next
    })
  }

  const send = () => {
    if (!input.trim()) return
    setMessages((prev) => [...prev, input.trim()])
    setInput("")
    setRunSignal((n) => n + 1)
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 items-center gap-2 border-b px-3">
        <Bot className="h-4 w-4 text-muted-foreground" />
        <div className="text-[12px] font-medium">{t("header")}</div>
        <Button
          size="sm"
          variant="outline"
          className="ml-auto h-7 gap-1 text-[11px]"
          onClick={addColumn}
          disabled={columns.length >= MAX_COMPARE_MODELS}
        >
          <Plus className="h-3 w-3" />
          {t("addColumn")}
        </Button>
      </div>

      <div className="overflow-x-auto">
        <div className="flex border-b" style={{ minWidth: `${columns.length * 300}px` }}>
          {columns.map((col, i) => (
            <div
              key={col.key}
              className="flex min-w-[300px] flex-1 items-center gap-1 border-l px-2 py-1 first:border-l-0"
            >
              <Select
                value={col.model?.modelName ?? ""}
                onValueChange={(v) => updateColumn(i, v)}
              >
                <SelectTrigger className="h-7 flex-1 text-[11px]">
                  <SelectValue placeholder={t("pickModel")} />
                </SelectTrigger>
                <SelectContent>
                  {allTextModels.map((m) => (
                    <SelectItem key={m.id} value={m.modelName} className="text-[12px]">
                      {m.modelName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>

        <div className="flex min-h-0 flex-1" style={{ minWidth: `${columns.length * 300}px` }}>
          {columns.map((col, i) => (
            <ComparisonColumn
              key={col.key}
              model={col.model}
              temperature={temperature}
              maxTokens={maxTokens}
              systemPrompt={systemPrompt}
              externalMessages={messages}
              runSignal={runSignal}
              onRemove={() => removeColumn(i)}
              canRemove={columns.length > 1}
            />
          ))}
        </div>
      </div>

      <div className="border-t p-3">
        <div className="flex items-end gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault()
                send()
              }
            }}
            placeholder={t("inputPlaceholder")}
            className="min-h-[40px] resize-none text-[13px]"
            rows={2}
          />
          <Button
            size="sm"
            className="h-9 gap-1"
            onClick={send}
            disabled={!input.trim() || columns.every((c) => !c.model)}
          >
            <Send className="h-3 w-3" />
            {t("sendAll")}
          </Button>
        </div>
      </div>
    </div>
  )
}
