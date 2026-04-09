import type { RequestMetrics, CircuitEvent } from "../types"

const PLAYSTATUS_URL = process.env.PLAYSTATUS_WEBHOOK_URL
const PLAYSTATUS_TOKEN = process.env.PLAYSTATUS_INGEST_TOKEN

export async function emitToPlayStatus(metrics: RequestMetrics): Promise<void> {
  if (!PLAYSTATUS_URL || !PLAYSTATUS_TOKEN) return

  const res = await fetch(`${PLAYSTATUS_URL}/api/ingest/metric`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${PLAYSTATUS_TOKEN}`,
    },
    body: JSON.stringify({
      model: metrics.model,
      provider: metrics.provider,
      timestamp: metrics.timestamp,
      success: metrics.success,
      latencyMs: metrics.totalLatencyMs,
      ttftMs: metrics.ttftMs,
      tokensPerSec: metrics.tokensPerSec,
      inputTokens: metrics.inputTokens,
      outputTokens: metrics.outputTokens,
      finishReason: metrics.finishReason,
      errorCode: metrics.success ? null : metrics.finishReason,
      isStreaming: metrics.ttftMs != null,
      costUsd: metrics.costUsd,
    }),
    signal: AbortSignal.timeout(5000),
  })

  if (!res.ok) {
    console.error(`[PlayStatus] Ingest failed: ${res.status} ${res.statusText}`)
  }
}

export async function emitCircuitEvent(event: CircuitEvent): Promise<void> {
  if (!PLAYSTATUS_URL || !PLAYSTATUS_TOKEN) return

  const res = await fetch(`${PLAYSTATUS_URL}/api/ingest/event`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${PLAYSTATUS_TOKEN}`,
    },
    body: JSON.stringify(event),
    signal: AbortSignal.timeout(5000),
  })

  if (!res.ok) {
    console.error(`[PlayStatus] Event ingest failed: ${res.status} ${res.statusText}`)
  }
}
