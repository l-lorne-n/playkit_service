"use client"

import * as React from "react"
import type { ChatClient, Message } from "playkit-sdk"

/**
 * Bridge between SDK's callback-based `textGenerationStream` and React state.
 *
 * SDK's `ChatClient.textGenerationStream({ onChunk, onComplete, onError })`
 * already parses SSE for us; we just accumulate chunks into the last
 * assistant message in `messages` state. The result is a useChat-like API
 * with no dependency on `@ai-sdk/react`.
 */

export interface UseChatOptions {
  systemPrompt?: string
  temperature?: number
  maxTokens?: number
}

export interface UseChatResult {
  messages: Message[]
  send: (text: string) => Promise<void>
  isStreaming: boolean
  error: Error | null
  clear: () => void
}

export function useChat(
  client: ChatClient | null,
  opts: UseChatOptions = {},
): UseChatResult {
  const [messages, setMessages] = React.useState<Message[]>([])
  const [isStreaming, setIsStreaming] = React.useState(false)
  const [error, setError] = React.useState<Error | null>(null)

  // Stable reference for the latest messages, so `send` doesn't capture
  // a stale array if called twice in quick succession.
  const messagesRef = React.useRef<Message[]>([])
  React.useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  const send = React.useCallback(
    async (text: string) => {
      if (!client) return
      const trimmed = text.trim()
      if (!trimmed) return

      const userMsg: Message = { role: "user", content: trimmed }
      const assistantMsg: Message = { role: "assistant", content: "" }
      const baseHistory = messagesRef.current
      const fullHistory: Message[] = [...baseHistory, userMsg]
      const optimistic: Message[] = [...fullHistory, assistantMsg]

      messagesRef.current = optimistic
      setMessages(optimistic)
      setError(null)
      setIsStreaming(true)

      const messagesForApi: Message[] = opts.systemPrompt
        ? [{ role: "system", content: opts.systemPrompt }, ...fullHistory]
        : fullHistory

      let acc = ""
      try {
        await client.textGenerationStream({
          messages: messagesForApi,
          temperature: opts.temperature,
          maxTokens: opts.maxTokens,
          onChunk: (chunk: string) => {
            acc += chunk
            setMessages((prev) => {
              const last = prev[prev.length - 1]
              if (last?.role !== "assistant") return prev
              const next: Message[] = [
                ...prev.slice(0, -1),
                { ...last, content: acc },
              ]
              messagesRef.current = next
              return next
            })
          },
          onComplete: () => {
            setIsStreaming(false)
          },
          onError: (err: Error) => {
            setError(err)
            setIsStreaming(false)
          },
        })
      } catch (err) {
        setError(err instanceof Error ? err : new Error(String(err)))
        setIsStreaming(false)
      }
    },
    [client, opts.systemPrompt, opts.temperature, opts.maxTokens],
  )

  const clear = React.useCallback(() => {
    messagesRef.current = []
    setMessages([])
    setError(null)
  }, [])

  return { messages, send, isStreaming, error, clear }
}
