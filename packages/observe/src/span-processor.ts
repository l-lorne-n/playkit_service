import type { SpanProcessor, ReadableSpan } from "@opentelemetry/sdk-trace-node"
import type { Context } from "@opentelemetry/api"
import { extractMetrics } from "./span-extractor"
import { emitToPlayStatus } from "./emitters/health"

const AI_PROVIDER_SPAN_NAMES = new Set([
  "ai.streamText.doStream",
  "ai.generateText.doGenerate",
  "ai.generateObject.doGenerate",
  "ai.streamObject.doStream",
])

export class PlayKitSpanProcessor implements SpanProcessor {
  onStart(_span: unknown, _parentContext: Context): void {
    // No action needed on span start
  }

  onEnd(span: ReadableSpan): void {
    if (!this.isAIProviderSpan(span)) return

    const metrics = extractMetrics(span)

    // Fire-and-forget to PlayStatus
    emitToPlayStatus(metrics).catch((err) => {
      console.error("[PlayKitSpanProcessor] Failed to emit to PlayStatus:", err)
    })
  }

  async forceFlush(): Promise<void> {
    // No internal buffering — all emissions are fire-and-forget
  }

  async shutdown(): Promise<void> {
    // Nothing to clean up
  }

  private isAIProviderSpan(span: ReadableSpan): boolean {
    return (
      span.instrumentationScope.name === "ai" &&
      AI_PROVIDER_SPAN_NAMES.has(span.name)
    )
  }
}
