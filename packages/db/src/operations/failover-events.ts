/**
 * Failover Events Recording
 *
 * Records all failover events for analytics, debugging, and alerting.
 * Supports:
 * - Provider failover events
 * - Model circuit breaker triggers
 * - Global last resort activations
 * - Complete failure events
 */

// `after` 通过 dynamic import 使用，避免将 next/server 的 server-only 标记
// 污染任何间接 import 本模块的 client component
function after(fn: () => Promise<void> | void): void {
  import("next/server").then((mod) => mod.after(fn)).catch(() => {
    Promise.resolve().then(fn).catch((e) => {
      console.error("[DB] after fallback failed", e)
    })
  })
}
import { db } from "../drizzle"
import { failover_events } from "../schema/schema"
import { eq, and, or, desc, sql, gte, lte } from "drizzle-orm"
import { ModelType } from "./global-failover"

// ============================================================================
// Types
// ============================================================================

export type FailoverEventType =
  | "provider_failover"     // Switched to different provider within same model
  | "model_circuit_open"    // Model circuit breaker triggered
  | "global_last_resort"    // Fell back to global last resort model
  | "all_failed"            // All providers and global last resort failed

export type ErrorCategory =
  | "timeout"
  | "rate_limit"
  | "auth"
  | "network"
  | "server"
  | "validation"
  | "moderation"
  | "quota"
  | "model_not_found"
  | "unknown"

export interface FailedProviderAttempt {
  templateId: string
  provider: string
  modelName: string
  error: string
  errorCode: string
  latencyMs: number
  timestamp: number
}

export interface FailoverEventInput {
  requestId: string
  gameId?: string
  originalModel: string
  actualModel: string
  modelType: ModelType
  eventType: FailoverEventType
  failedProviders: FailedProviderAttempt[]
  errorCategory?: ErrorCategory
  success: boolean
  totalAttempts: number
  totalLatencyMs: number
}

export interface FailoverEvent extends FailoverEventInput {
  id: string
  createdAt: string
}

export interface FailoverStatsInput {
  startTime?: Date
  endTime?: Date
  gameId?: string
  modelType?: ModelType
  eventType?: FailoverEventType
}

export interface FailoverStats {
  totalEvents: number
  successCount: number
  failureCount: number
  successRate: number
  avgAttempts: number
  avgLatencyMs: number
  byEventType: Record<string, number>
  byErrorCategory: Record<string, number>
  byModelType: Record<string, number>
  topFailingModels: Array<{
    model: string
    failures: number
    modelType: ModelType
  }>
}

// ============================================================================
// Event Recording
// ============================================================================

/**
 * Record a failover event
 */
export async function recordFailoverEvent(event: FailoverEventInput): Promise<string> {
  try {
    const result = await db
      .insert(failover_events)
      .values({
        request_id: event.requestId,
        game_id: event.gameId ?? null,
        original_model: event.originalModel,
        actual_model: event.actualModel,
        model_type: event.modelType,
        event_type: event.eventType,
        failed_providers: event.failedProviders,
        error_category: event.errorCategory ?? null,
        success: event.success,
        total_attempts: event.totalAttempts,
        total_latency_ms: event.totalLatencyMs,
      })
      .returning({ id: failover_events.id })

    const eventId = result[0].id
    console.log(`[FAILOVER-EVENT] Recorded ${event.eventType} event: ${eventId}`)
    return eventId
  } catch (error) {
    // Don't throw - event recording should not fail the request
    console.error("[FAILOVER-EVENT] Failed to record event:", error)
    return ""
  }
}

/**
 * Async (fire-and-forget) version of recordFailoverEvent
 *
 * Uses Next.js after() API to execute event recording after the response is sent.
 * This removes 5-20ms from the critical path per failover attempt.
 *
 */
export function recordFailoverEventAsync(event: FailoverEventInput): void {
  after(async () => {
    await recordFailoverEvent(event)
  })
}

/**
 * Record a provider failover event (switched to different provider)
 */
export async function recordProviderFailover(
  requestId: string,
  gameId: string | undefined,
  modelName: string,
  modelType: ModelType,
  failedProviders: FailedProviderAttempt[],
  actualProvider: string,
  totalLatencyMs: number
): Promise<void> {
  await recordFailoverEvent({
    requestId,
    gameId,
    originalModel: modelName,
    actualModel: modelName, // Same model, different provider
    modelType,
    eventType: "provider_failover",
    failedProviders,
    errorCategory: classifyPrimaryError(failedProviders),
    success: true,
    totalAttempts: failedProviders.length + 1,
    totalLatencyMs,
  })
}

/**
 * Record a circuit breaker open event
 */
export async function recordCircuitBreakerOpen(
  requestId: string,
  gameId: string | undefined,
  modelName: string,
  modelType: ModelType,
  fallbackModel: string | null
): Promise<void> {
  await recordFailoverEvent({
    requestId,
    gameId,
    originalModel: modelName,
    actualModel: fallbackModel ?? modelName,
    modelType,
    eventType: "model_circuit_open",
    failedProviders: [],
    success: fallbackModel !== null,
    totalAttempts: 1,
    totalLatencyMs: 0,
  })
}

/**
 * Record a global last resort activation
 */
export async function recordGlobalLastResortUsed(
  requestId: string,
  gameId: string | undefined,
  originalModel: string,
  fallbackModel: string,
  modelType: ModelType,
  failedProviders: FailedProviderAttempt[],
  success: boolean,
  totalLatencyMs: number
): Promise<void> {
  await recordFailoverEvent({
    requestId,
    gameId,
    originalModel,
    actualModel: fallbackModel,
    modelType,
    eventType: "global_last_resort",
    failedProviders,
    errorCategory: classifyPrimaryError(failedProviders),
    success,
    totalAttempts: failedProviders.length + 1,
    totalLatencyMs,
  })
}

/**
 * Record a complete failure (all options exhausted)
 */
export async function recordAllFailed(
  requestId: string,
  gameId: string | undefined,
  modelName: string,
  modelType: ModelType,
  failedProviders: FailedProviderAttempt[],
  totalLatencyMs: number
): Promise<void> {
  await recordFailoverEvent({
    requestId,
    gameId,
    originalModel: modelName,
    actualModel: modelName,
    modelType,
    eventType: "all_failed",
    failedProviders,
    errorCategory: classifyPrimaryError(failedProviders),
    success: false,
    totalAttempts: failedProviders.length,
    totalLatencyMs,
  })
}

// ============================================================================
// Statistics
// ============================================================================

/**
 * Get failover statistics for a time period
 * Uses the PostgreSQL function defined in the migration
 */
export async function getFailoverStats(input: FailoverStatsInput = {}): Promise<FailoverStats> {
  try {
    const startTime = input.startTime ?? new Date(Date.now() - 24 * 60 * 60 * 1000) // Default: 24 hours ago
    const endTime = input.endTime ?? new Date()

    const result = await db.execute<{
      total_events: string
      success_count: string
      failure_count: string
      success_rate: string
      avg_attempts: string
      avg_latency_ms: string
      by_event_type: Record<string, number>
      by_error_category: Record<string, number>
      by_model_type: Record<string, number>
      top_failing_models: Array<{
        model: string
        failures: number
        modelType: ModelType
      }>
    }>(sql`
      SELECT * FROM get_failover_stats(
        ${startTime.toISOString()}::timestamptz,
        ${endTime.toISOString()}::timestamptz,
        ${input.gameId ?? null}::uuid,
        ${input.modelType ?? null}::varchar
      )
    `)

    if (result.rows.length === 0) {
      return {
        totalEvents: 0,
        successCount: 0,
        failureCount: 0,
        successRate: 0,
        avgAttempts: 0,
        avgLatencyMs: 0,
        byEventType: {},
        byErrorCategory: {},
        byModelType: {},
        topFailingModels: [],
      }
    }

    const row = result.rows[0]
    return {
      totalEvents: parseInt(row.total_events) || 0,
      successCount: parseInt(row.success_count) || 0,
      failureCount: parseInt(row.failure_count) || 0,
      successRate: parseFloat(row.success_rate) || 0,
      avgAttempts: parseFloat(row.avg_attempts) || 0,
      avgLatencyMs: parseFloat(row.avg_latency_ms) || 0,
      byEventType: row.by_event_type || {},
      byErrorCategory: row.by_error_category || {},
      byModelType: row.by_model_type || {},
      topFailingModels: row.top_failing_models || [],
    }
  } catch (error) {
    console.error("[FAILOVER-STATS] Failed to get stats:", error)
    return {
      totalEvents: 0,
      successCount: 0,
      failureCount: 0,
      successRate: 0,
      avgAttempts: 0,
      avgLatencyMs: 0,
      byEventType: {},
      byErrorCategory: {},
      byModelType: {},
      topFailingModels: [],
    }
  }
}

/**
 * Get recent failover events
 */
export async function getRecentFailoverEvents(
  options: {
    limit?: number
    gameId?: string
    modelType?: ModelType
    eventType?: FailoverEventType
    successOnly?: boolean
  } = {}
): Promise<FailoverEvent[]> {
  try {
    const limit = options.limit ?? 50

    // Build where conditions dynamically
    const conditions = []
    if (options.gameId) {
      conditions.push(eq(failover_events.game_id, options.gameId))
    }
    if (options.modelType) {
      conditions.push(eq(failover_events.model_type, options.modelType))
    }
    if (options.eventType) {
      conditions.push(eq(failover_events.event_type, options.eventType))
    }
    if (options.successOnly !== undefined && options.successOnly !== null) {
      conditions.push(eq(failover_events.success, options.successOnly))
    }

    const result = await db
      .select({
        id: failover_events.id,
        request_id: failover_events.request_id,
        game_id: failover_events.game_id,
        original_model: failover_events.original_model,
        actual_model: failover_events.actual_model,
        model_type: failover_events.model_type,
        event_type: failover_events.event_type,
        failed_providers: failover_events.failed_providers,
        error_category: failover_events.error_category,
        success: failover_events.success,
        total_attempts: failover_events.total_attempts,
        total_latency_ms: failover_events.total_latency_ms,
        created_at: failover_events.created_at,
      })
      .from(failover_events)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(failover_events.created_at))
      .limit(limit)

    return result.map((row) => ({
      id: row.id,
      requestId: row.request_id,
      gameId: row.game_id ?? undefined,
      originalModel: row.original_model,
      actualModel: row.actual_model,
      modelType: row.model_type as ModelType,
      eventType: row.event_type as FailoverEventType,
      failedProviders: (row.failed_providers as FailedProviderAttempt[]) || [],
      errorCategory: row.error_category as ErrorCategory | undefined,
      success: row.success,
      totalAttempts: row.total_attempts,
      totalLatencyMs: row.total_latency_ms ?? 0,
      createdAt: row.created_at ?? "",
    }))
  } catch (error) {
    console.error("[FAILOVER-EVENTS] Failed to get recent events:", error)
    return []
  }
}

/**
 * Get failure rate for a specific model (for alerting)
 */
export async function getModelFailureRate(
  modelName: string,
  windowMinutes: number = 60
): Promise<{ totalRequests: number; failedRequests: number; failureRate: number }> {
  try {
    const windowStart = new Date(Date.now() - windowMinutes * 60 * 1000)

    const result = await db
      .select({
        total: sql<number>`COUNT(*)`,
        failed: sql<number>`COUNT(*) FILTER (WHERE ${failover_events.success} = false)`,
      })
      .from(failover_events)
      .where(
        and(
          eq(failover_events.original_model, modelName),
          gte(failover_events.created_at, windowStart.toISOString())
        )
      )

    const total = parseInt(String(result[0]?.total ?? 0)) || 0
    const failed = parseInt(String(result[0]?.failed ?? 0)) || 0
    const rate = total > 0 ? (failed / total) * 100 : 0

    return {
      totalRequests: total,
      failedRequests: failed,
      failureRate: Math.round(rate * 100) / 100,
    }
  } catch (error) {
    console.error("[FAILOVER-EVENTS] Failed to get model failure rate:", error)
    return { totalRequests: 0, failedRequests: 0, failureRate: 0 }
  }
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up old failover events (older than specified days)
 */
export async function cleanupOldFailoverEvents(retentionDays: number = 30): Promise<number> {
  try {
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000)

    const result = await db
      .delete(failover_events)
      .where(lte(failover_events.created_at, cutoffDate.toISOString()))
      .returning({ id: failover_events.id })

    const deletedCount = result.length
    console.log(`[FAILOVER-EVENTS] Cleaned up ${deletedCount} old events`)
    return deletedCount
  } catch (error) {
    console.error("[FAILOVER-EVENTS] Failed to cleanup old events:", error)
    return 0
  }
}

// ============================================================================
// Helpers
// ============================================================================

/**
 * Classify the primary error from a list of failed attempts
 */
function classifyPrimaryError(failedProviders: FailedProviderAttempt[]): ErrorCategory {
  if (failedProviders.length === 0) {
    return "unknown"
  }

  // Use the most recent error as the primary
  const lastAttempt = failedProviders[failedProviders.length - 1]
  return mapErrorCodeToCategory(lastAttempt.errorCode)
}

/**
 * Map error code to error category
 */
function mapErrorCodeToCategory(errorCode: string): ErrorCategory {
  const code = errorCode.toLowerCase()

  if (code.includes("timeout") || code.includes("deadline")) {
    return "timeout"
  }
  if (code.includes("rate") || code.includes("throttl") || code.includes("429")) {
    return "rate_limit"
  }
  if (code.includes("auth") || code.includes("key") || code.includes("401")) {
    return "auth"
  }
  if (code.includes("network") || code.includes("connection") || code.includes("fetch")) {
    return "network"
  }
  if (code.includes("quota") || code.includes("billing") || code.includes("402")) {
    return "quota"
  }
  if (code.includes("model") || code.includes("not_found")) {
    return "model_not_found"
  }
  if (code.includes("moderation") || code.includes("content") || code.includes("safety")) {
    return "moderation"
  }
  if (code.includes("valid") || code.includes("request") || code.includes("400")) {
    return "validation"
  }
  if (code.includes("500") || code.includes("502") || code.includes("503") || code.includes("server")) {
    return "server"
  }

  return "unknown"
}
