"use client"

import * as React from "react"
import { useSDK } from "../_components/sdk-provider"

/**
 * The PlayKit JS SDK does not yet ship a `ThreeDClient`, so this hook is the
 * temporary direct-fetch bridge for AI Studio's 3D panel. It calls the same
 * /ai/<gameId>/v2/3d endpoint a future SDK client would, with the same Bearer
 * token (read via `sdk.getToken()`).
 *
 * The hook deliberately mimics the shape of `useChat` from
 * `_lib/stream-to-react`: caller invokes `start(...)`, observes `state`, and
 * the panel re-renders on transitions. When SDK adds ThreeDClient, swap the
 * fetch + polling internals for `sdk.createThreeDClient(...)` — the panel
 * component need not change.
 */

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "https://api.playkit.ai"

interface StartParams {
  prompt: string
  negativePrompt?: string
}

export type Task3DState =
  | { kind: "idle" }
  | {
      kind: "running"
      taskId: string
      status: "queued" | "running"
      progress?: number
    }
  | {
      kind: "success"
      taskId: string
      output: unknown
    }
  | { kind: "error"; message: string }

interface CreateTaskResponse {
  task_id: string
  status: string
  progress?: number
  poll_url?: string
  poll_interval?: number
  created_at?: string
}

interface PollTaskResponse {
  task_id: string
  status: "queued" | "running" | "success" | "failed" | "banned" | "expired"
  progress?: number
  output?: unknown
  poll_interval?: number
  error?: { code: string; message: string }
}

interface UseThreeDGenerationOptions {
  gameId: string
  modelName: string | null
}

export function use3DGeneration({ gameId, modelName }: UseThreeDGenerationOptions) {
  const sdk = useSDK()
  const [state, setState] = React.useState<Task3DState>({ kind: "idle" })
  const pollTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortRef = React.useRef<AbortController | null>(null)

  // Cancel polling on unmount.
  React.useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current)
      if (abortRef.current) abortRef.current.abort()
    }
  }, [])

  const reset = React.useCallback(() => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current)
      pollTimerRef.current = null
    }
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
    setState({ kind: "idle" })
  }, [])

  const poll = React.useCallback(
    async (taskId: string, intervalMs: number) => {
      const token = sdk.getToken()
      if (!token) {
        setState({ kind: "error", message: "SDK token unavailable" })
        return
      }
      pollTimerRef.current = setTimeout(async () => {
        try {
          abortRef.current = new AbortController()
          const res = await fetch(
            `${BASE_URL}/ai/${gameId}/v2/3d/${taskId}`,
            {
              method: "GET",
              headers: { Authorization: `Bearer ${token}` },
              signal: abortRef.current.signal,
            },
          )
          if (!res.ok) {
            const body = await res.text()
            setState({
              kind: "error",
              message: `Poll failed (${res.status}): ${body.slice(0, 200)}`,
            })
            return
          }
          const body: PollTaskResponse = await res.json()
          if (body.status === "success") {
            setState({ kind: "success", taskId, output: body.output })
            return
          }
          if (
            body.status === "failed" ||
            body.status === "banned" ||
            body.status === "expired"
          ) {
            setState({
              kind: "error",
              message: body.error?.message ?? `Task ${body.status}`,
            })
            return
          }
          // queued / running — keep polling
          setState({
            kind: "running",
            taskId,
            status: body.status,
            progress: body.progress,
          })
          const nextInterval = (body.poll_interval ?? 5) * 1000
          void poll(taskId, nextInterval)
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return
          setState({
            kind: "error",
            message: err instanceof Error ? err.message : String(err),
          })
        }
      }, intervalMs)
    },
    [sdk, gameId],
  )

  const start = React.useCallback(
    async ({ prompt, negativePrompt }: StartParams) => {
      if (!modelName) {
        setState({ kind: "error", message: "No model selected" })
        return
      }
      const token = sdk.getToken()
      if (!token) {
        setState({ kind: "error", message: "SDK token unavailable" })
        return
      }
      setState({ kind: "running", taskId: "(submitting)", status: "queued" })
      try {
        const res = await fetch(`${BASE_URL}/ai/${gameId}/v2/3d`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: modelName,
            prompt,
            negative_prompt: negativePrompt,
          }),
        })
        if (!res.ok) {
          const body = await res.text()
          setState({
            kind: "error",
            message: `Create failed (${res.status}): ${body.slice(0, 200)}`,
          })
          return
        }
        const body: CreateTaskResponse = await res.json()
        setState({
          kind: "running",
          taskId: body.task_id,
          status: "queued",
          progress: body.progress ?? 0,
        })
        const interval = (body.poll_interval ?? 5) * 1000
        void poll(body.task_id, interval)
      } catch (err) {
        setState({
          kind: "error",
          message: err instanceof Error ? err.message : String(err),
        })
      }
    },
    [sdk, gameId, modelName, poll],
  )

  return { start, state, reset }
}
