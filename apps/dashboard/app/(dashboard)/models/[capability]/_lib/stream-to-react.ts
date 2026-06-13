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

/** Reasoning effort levels accepted by the SDK's `thinking.effort`. */
export type Effort = "minimal" | "low" | "medium" | "high" | "max"

/** SDK `Message` plus the UI-only reasoning the model streamed for it. */
export type PlaygroundMessage = Message & { reasoning?: string }

export interface UseChatOptions {
  systemPrompt?: string
  temperature?: number
  maxTokens?: number
  /**
   * "off" force-disables thinking; an Effort requests that level; omitting it
   * lets the API apply its default (weakest) effort.
   */
  effort?: Effort | "off"
}

export interface UseChatResult {
  messages: PlaygroundMessage[]
  send: (text: string) => Promise<void>
  isStreaming: boolean
  error: Error | null
  clear: () => void
}

export function useChat(
  client: ChatClient | null,
  opts: UseChatOptions = {},
): UseChatResult {
  const [messages, setMessages] = React.useState<PlaygroundMessage[]>([])
  const [isStreaming, setIsStreaming] = React.useState(false)
  const [error, setError] = React.useState<Error | null>(null)

  // Stable reference for the latest messages, so `send` doesn't capture
  // a stale array if called twice in quick succession.
  const messagesRef = React.useRef<PlaygroundMessage[]>([])
  React.useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  const send = React.useCallback(
    async (text: string) => {
      if (!client) return
      const trimmed = text.trim()
      if (!trimmed) return

      const userMsg: PlaygroundMessage = { role: "user", content: trimmed }
      const assistantMsg: PlaygroundMessage = { role: "assistant", content: "" }
      const baseHistory = messagesRef.current
      const fullHistory: PlaygroundMessage[] = [...baseHistory, userMsg]
      const optimistic: PlaygroundMessage[] = [...fullHistory, assistantMsg]

      messagesRef.current = optimistic
      setMessages(optimistic)
      setError(null)
      setIsStreaming(true)

      // Send only {role, content} to the API — drop the UI-only `reasoning`.
      const history: Message[] = fullHistory.map((m) => ({
        role: m.role,
        content: m.content,
      }))
      const messagesForApi: Message[] = opts.systemPrompt
        ? [{ role: "system", content: opts.systemPrompt }, ...history]
        : history

      let acc = ""
      let reasoningAcc = ""
      try {
        await client.textGenerationStream({
          messages: messagesForApi,
          temperature: opts.temperature,
          maxTokens: opts.maxTokens,
          ...(opts.effort === "off"
            ? { thinking: { enabled: false } }
            : opts.effort
              ? { thinking: { enabled: true, effort: opts.effort } }
              : {}),
          onChunk: (chunk: string) => {
            acc += chunk
            setMessages((prev) => {
              const last = prev[prev.length - 1]
              if (last?.role !== "assistant") return prev
              const next: PlaygroundMessage[] = [
                ...prev.slice(0, -1),
                { ...last, content: acc },
              ]
              messagesRef.current = next
              return next
            })
          },
          onReasoning: (chunk: string) => {
            reasoningAcc += chunk
            setMessages((prev) => {
              const last = prev[prev.length - 1]
              if (last?.role !== "assistant") return prev
              const next: PlaygroundMessage[] = [
                ...prev.slice(0, -1),
                { ...last, reasoning: reasoningAcc },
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
    [client, opts.systemPrompt, opts.temperature, opts.maxTokens, opts.effort],
  )

  const clear = React.useCallback(() => {
    messagesRef.current = []
    setMessages([])
    setError(null)
  }, [])

  return { messages, send, isStreaming, error, clear }
}
