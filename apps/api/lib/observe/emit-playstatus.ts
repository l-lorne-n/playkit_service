import { after } from "next/server"
import { emitToPlayStatus } from "@playkit/observe"

export type PlayStatusEmitInput = {
  model: string
  provider: string
  startTime: number // ms, e.g. ctx.startTime / Date.now() at request start
  success: boolean
  ttftMs?: number
  tokensPerSec?: number
  inputTokens?: number
  outputTokens?: number
  costUsd?: number
  errorCode?: string | null
  finishReason?: string
  isStreaming?: boolean
}

/**
 * Emit an AI request's result to PlayStatus after the HTTP response is sent.
 *
 * For model types that DON'T go through an AI SDK path PlayKitSpanProcessor
 * captures (image, transcribe, 3D, embed), the handler must call this
 * explicitly so PlayStatus sees the metric.
 */
export function emitPlayStatusMetric(input: PlayStatusEmitInput): void {
  const totalLatencyMs = Math.max(0, Date.now() - input.startTime)
  after(async () => {
    try {
      await emitToPlayStatus({
        model: input.model,
        provider: input.provider,
        totalLatencyMs,
        ttftMs: input.ttftMs,
        tokensPerSec: input.tokensPerSec,
        inputTokens: input.inputTokens,
        outputTokens: input.outputTokens,
        costUsd: input.costUsd,
        success: input.success,
        finishReason: input.finishReason ?? (input.success ? "stop" : input.errorCode ?? "error"),
        timestamp: Date.now(),
      })
    } catch (err) {
      console.error("[PlayStatus] emit failed:", err)
    }
  })
}
