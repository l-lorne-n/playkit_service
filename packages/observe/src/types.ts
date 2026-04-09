export interface RequestMetrics {
  // Model info
  model: string
  provider: string

  // Timing — from AI SDK spans
  totalLatencyMs: number
  ttftMs?: number
  msToFinish?: number

  // Throughput — from AI SDK spans
  tokensPerSec?: number

  // Token usage
  inputTokens?: number
  outputTokens?: number

  // Result
  success: boolean
  finishReason: string

  // PlayKit custom attributes (injected via span.setAttribute)
  requestId?: string
  gameId?: string
  userId?: string
  costUsd?: number
  costTokensUsd?: number
  costCallsUsd?: number
  failoverAttempts?: number
  failoverReason?: string

  // Timestamp
  timestamp: number
}

export interface CircuitEvent {
  type: "circuit_state_change"
  model: string
  from: string
  to: string
  reason: string
  timestamp: number
}
