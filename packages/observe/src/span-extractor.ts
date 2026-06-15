import type { ReadableSpan } from "@opentelemetry/sdk-trace-node"
import type { RequestMetrics } from "./types"

export function extractMetrics(span: ReadableSpan): RequestMetrics {
  const attrs = span.attributes

  // Calculate duration from OTEL HrTime [seconds, nanoseconds]
  const durationMs =
    (span.endTime[0] - span.startTime[0]) * 1000 +
    (span.endTime[1] - span.startTime[1]) / 1e6

  return {
    // Model info. Prefer the canonical catalogue name PlayKit injects via AI SDK
    // telemetry metadata (ai.telemetry.metadata.playkitModelName, e.g.
    // "claude-opus-4.8") so PlayStatus monitors match; fall back to the AI SDK's
    // provider-specific id (e.g. "claude-opus-4-8").
    model: String(
      attrs["ai.telemetry.metadata.playkitModelName"] ??
        attrs["playkit.model_name"] ??
        attrs["ai.model.id"] ??
        attrs["gen_ai.request.model"] ??
        "unknown",
    ),
    // Prefer the real PlayKit supplier (jiekou / 302ai / gateway / …) injected via
    // telemetry metadata. The raw ai.model.provider is the AI-SDK provider id
    // (e.g. "google.generative-ai"), which collapses every aggregator serving a
    // Gemini/Claude model into one bucket and hides which supplier actually failed.
    provider: String(
      attrs["ai.telemetry.metadata.playkitProvider"] ??
        attrs["ai.model.provider"] ??
        attrs["gen_ai.system"] ??
        "unknown",
    ),

    // Timing
    totalLatencyMs: Math.round(durationMs),
    ttftMs: asNumber(attrs["ai.stream.msToFirstChunk"]),
    msToFinish: asNumber(attrs["ai.stream.msToFinish"]),

    // Throughput
    tokensPerSec: asNumber(attrs["ai.stream.avgCompletionTokensPerSecond"]),

    // Token usage
    inputTokens: asNumber(attrs["ai.usage.promptTokens"] ?? attrs["gen_ai.usage.input_tokens"]),
    outputTokens: asNumber(attrs["ai.usage.completionTokens"] ?? attrs["gen_ai.usage.output_tokens"]),

    // Result
    success: span.status.code !== 2, // SpanStatusCode.ERROR = 2
    finishReason: String(attrs["gen_ai.response.finish_reasons"] ?? ""),

    // PlayKit custom attributes
    requestId: asString(attrs["playkit.request_id"]),
    gameId: asString(attrs["playkit.game_id"]),
    userId: asString(attrs["playkit.user_id"]),
    costUsd: asNumber(attrs["playkit.cost.total_usd"]),
    costTokensUsd: asNumber(attrs["playkit.cost.tokens_usd"]),
    costCallsUsd: asNumber(attrs["playkit.cost.calls_usd"]),
    failoverAttempts: asNumber(attrs["playkit.failover.attempts"]),
    failoverReason: asString(attrs["playkit.failover.reason"]),

    timestamp: Date.now(),
  }
}

function asNumber(val: unknown): number | undefined {
  if (typeof val === "number") return val
  if (typeof val === "string") {
    const n = parseFloat(val)
    return isNaN(n) ? undefined : n
  }
  return undefined
}

function asString(val: unknown): string | undefined {
  if (typeof val === "string" && val.length > 0) return val
  return undefined
}
