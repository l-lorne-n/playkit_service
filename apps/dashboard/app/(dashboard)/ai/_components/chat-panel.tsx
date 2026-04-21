"use client"

import * as React from "react"
import { useChat } from "@ai-sdk/react"
import { DefaultChatTransport, type UIMessage } from "ai"
import { useTranslations } from "next-intl"
import { Bot, Code, Send, Trash2, User } from "lucide-react"
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  ScrollArea,
  Textarea,
  cn,
} from "@playkit/ui"
import { StreamStatus } from "./stream-status"
import { CodeSnippets } from "./code-snippets"
import type { ModelRow } from "../_types"

interface Props {
  model: ModelRow | null
  temperature: number
  maxTokens: number
  systemPrompt: string
  onTokensUsed: (input: number, output: number) => void
  inputRef: React.RefObject<HTMLTextAreaElement | null>
}

function messageText(m: UIMessage): string {
  // UIMessage in v3 uses parts.
  const parts = (m as unknown as { parts?: Array<Record<string, unknown>> }).parts
  if (!Array.isArray(parts)) return ""
  return parts
    .map((p) => (typeof p.text === "string" ? (p.text as string) : ""))
    .join("")
}

export function ChatPanel({
  model,
  temperature,
  maxTokens,
  systemPrompt,
  onTokensUsed,
  inputRef,
}: Props) {
  const t = useTranslations("dashboard.aiStudio.chat")
  const [input, setInput] = React.useState("")

  const streamStartRef = React.useRef<number | null>(null)
  const streamedCharsRef = React.useRef(0)
  const [tokensPerSecond, setTokensPerSecond] = React.useState<number | null>(null)
  const [outputTokens, setOutputTokens] = React.useState(0)

  // Build a transport that targets our route with the extra body fields.
  const transport = React.useMemo(() => {
    return new DefaultChatTransport({
      api: "/api/ai/chat",
      prepareSendMessagesRequest: ({ messages, body }) => {
        return {
          body: {
            ...body,
            messages,
            modelName: model?.modelName,
            temperature,
            maxTokens,
            systemPrompt: systemPrompt.trim() || undefined,
          },
        }
      },
    })
  }, [model?.modelName, temperature, maxTokens, systemPrompt])

  const chat = useChat({
    transport,
    onFinish: () => {
      streamStartRef.current = null
    },
    onError: (e) => {
      console.error("[AI_STUDIO.chat] error", e)
    },
  })

  // Track rough tokens-per-second for the last assistant message.
  const lastAssistant = React.useMemo(() => {
    for (let i = chat.messages.length - 1; i >= 0; i--) {
      if (chat.messages[i].role === "assistant") return chat.messages[i]
    }
    return null
  }, [chat.messages])

  React.useEffect(() => {
    if (chat.status !== "streaming") {
      if (chat.status === "submitted") streamStartRef.current = Date.now()
      return
    }
    if (streamStartRef.current == null) streamStartRef.current = Date.now()
    if (!lastAssistant) return
    const text = messageText(lastAssistant)
    streamedCharsRef.current = text.length
    const elapsed = (Date.now() - streamStartRef.current) / 1000
    // Approximate: ~4 characters per token.
    const approxTokens = text.length / 4
    setOutputTokens(Math.round(approxTokens))
    if (elapsed > 0.1) setTokensPerSecond(approxTokens / elapsed)
  }, [chat.status, lastAssistant])

  // On finish, flush the final token estimate upward.
  React.useEffect(() => {
    if (chat.status === "ready" && outputTokens > 0) {
      // Input tokens rough = sum of user message chars / 4.
      const inputChars = chat.messages
        .filter((m) => m.role === "user")
        .map((m) => messageText(m).length)
        .reduce((a, b) => a + b, 0)
      onTokensUsed(Math.round(inputChars / 4), outputTokens)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.status])

  const send = () => {
    if (!input.trim() || !model || chat.status === "streaming") return
    chat.sendMessage({ text: input.trim() })
    setInput("")
  }

  const scrollRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const viewport = scrollRef.current?.closest(
      "[data-radix-scroll-area-viewport]",
    )
    if (viewport) {
      viewport.scrollTop = viewport.scrollHeight
    }
  }, [chat.messages.length, chat.status])

  const isStreaming = chat.status === "streaming" || chat.status === "submitted"

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 items-center justify-between border-b px-3">
        <div className="text-[12px] font-medium">
          {model ? model.modelName : t("noModelHeader")}
        </div>
        <div className="flex items-center gap-1">
          {model && (
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="ghost" size="sm" className="h-7 gap-1 text-[11px]">
                  <Code className="h-3 w-3" />
                  SDK
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle className="text-sm">SDK Code Snippets</DialogTitle>
                </DialogHeader>
                <CodeSnippets modelName={model.modelName} temperature={temperature} />
              </DialogContent>
            </Dialog>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 text-[11px]"
            onClick={() => {
              chat.setMessages([])
              setOutputTokens(0)
              setTokensPerSecond(null)
            }}
            disabled={chat.messages.length === 0}
          >
            <Trash2 className="h-3 w-3" />
            {t("clear")}
          </Button>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div ref={scrollRef} className="flex flex-col gap-3 p-4">
          {chat.messages.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-center text-[12px] text-muted-foreground">
              <Bot className="h-6 w-6" />
              <div>{t("empty")}</div>
            </div>
          )}
          {chat.messages.map((m) => (
            <ChatBubble key={m.id} role={m.role} text={messageText(m)} />
          ))}
          {chat.error && (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-[11px] text-destructive">
              {chat.error.message}
            </div>
          )}
        </div>
      </ScrollArea>

      <StreamStatus
        isStreaming={isStreaming}
        tokensPerSecond={tokensPerSecond}
        outputTokens={outputTokens}
        costUsd={
          model
            ? (outputTokens / 1_000_000) * model.outputCostUsdPerMtok +
              (outputTokens > 0 ? model.usdCostPerCall : 0)
            : 0
        }
        onStop={() => chat.stop()}
      />

      <div className="border-t p-3">
        <div className="flex items-end gap-2">
          <Textarea
            ref={inputRef}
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
            disabled={!model || !input.trim() || isStreaming}
            onClick={send}
          >
            <Send className="h-3 w-3" />
            {t("send")}
          </Button>
        </div>
        <p className="mt-1 text-[10px] text-muted-foreground">{t("shortcut")}</p>
      </div>
    </div>
  )
}

function ChatBubble({ role, text }: { role: string; text: string }) {
  const isUser = role === "user"
  return (
    <div className={cn("flex gap-2", isUser ? "justify-end" : "justify-start")} aria-label={isUser ? "User message" : "AI message"}>
      {!isUser && (
        <div className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Bot className="h-3.5 w-3.5" />
        </div>
      )}
      <div
        className={cn(
          "max-w-[75%] whitespace-pre-wrap rounded-lg px-3 py-2 text-[13px] leading-relaxed",
          isUser
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-foreground",
        )}
      >
        {text || <span className="opacity-60">...</span>}
      </div>
      {isUser && (
        <div className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted">
          <User className="h-3.5 w-3.5" />
        </div>
      )}
    </div>
  )
}
