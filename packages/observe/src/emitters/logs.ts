import type { RequestMetrics } from "../types"

// Re-uses existing Axiom integration from @playkit/db
// This emitter is a bridge — extracts structured log data from spans
// and formats it for the existing createLog() function

export function formatForAxiomLog(metrics: RequestMetrics) {
  return {
    action: "ai_completion",
    details: {
      request: {
        provider: metrics.provider,
        actual_model: metrics.model,
      },
      response: {
        response_time: metrics.totalLatencyMs,
        ttft_ms: metrics.ttftMs,
        tokens_per_sec: metrics.tokensPerSec,
        usage: {
          prompt_tokens: metrics.inputTokens,
          completion_tokens: metrics.outputTokens,
          total_tokens: (metrics.inputTokens ?? 0) + (metrics.outputTokens ?? 0),
        },
        finish_reason: metrics.finishReason,
      },
      cost: metrics.costUsd != null
        ? {
            total_usd: metrics.costUsd,
            tokens_usd: metrics.costTokensUsd,
            calls_usd: metrics.costCallsUsd,
          }
        : undefined,
      failover: metrics.failoverAttempts
        ? {
            attempts: metrics.failoverAttempts,
            reason: metrics.failoverReason,
          }
        : undefined,
    },
  }
}
