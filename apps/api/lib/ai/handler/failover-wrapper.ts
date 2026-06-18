/**
 * AI Failover Wrapper for Handler Integration
 *
 * Provides seamless failover integration with the modular AI handler architecture.
 * Supports:
 * - Circuit breaker pattern (Redis-based)
 * - Global last resort by model type
 * - Provider-level failover with weighted selection
 * - Event recording for analytics
 * - Streaming response support
 */

import { NextResponse } from "next/server"
import { createChatModel, isErrorResponse } from "@/lib/ai"
import { resolveModel, type ModelResolutionSuccess, type ModelType } from "@/lib/ai/middleware/resolve-model"
import { AIErrors } from "@/lib/ai/response/error-response"
import { logImmediately } from "@/lib/log-utils"
import { captureApiError } from "@playkit/common/sentry"
import { generateUUID } from "@playkit/db"
import {
  isModelCircuitOpen,
  recordModelFailure,
  recordModelSuccess,
  canAttemptHalfOpen,
  getModelCircuitState,
} from "@/lib/ai/circuit-breaker"
import { getEffectiveFallback, type ModelType as FailoverModelType } from "@playkit/db"
import {
  recordFailoverEvent,
  type FailedProviderAttempt,
  type FailoverEventType,
} from "@playkit/db"
import { classifyAIError } from "@/lib/ai/error-classifier"
import { buildByokTemplate } from "@/lib/ai/byok"
import { recordProviderSuccess, recordProviderFailure, resolveTemplateApiKey, selectKeyForProvider, markProviderKeyFailed } from "@playkit/db"
import { ERROR_CODES } from "@playkit/common/errors"
import { checkSimulatedFailure } from "@/lib/ai/simulation"
import { isRequestTimedOut } from "@/lib/constants/timeout"
import { createTimeoutController, isTimeoutError } from "@/lib/utils/timeout-controller"
import type { PlatformModelTemplate, Token, Game } from "@playkit/db"

// Upper bound on same-provider key rotations per template attempt (pool mode only)
const MAX_POOL_ATTEMPTS = 3

// ============================================================================
// Types
// ============================================================================

export interface FailoverConfig {
  maxAttempts?: number
  delayMs?: number
  enableCircuitBreaker?: boolean
  enableGlobalLastResort?: boolean
}

export interface FailoverContext {
  gameId: string
  userId: string
  requestId: string
  startTime: number
  modelType: FailoverModelType
  originalModel: string
  billingInfo?: {
    billedTo: string
    billingMode: "player" | "developer"
  }
  /** Original request body for error diagnostics (logged on failure) */
  requestBody?: unknown
  /**
   * Studio owner (game.owner_id) for BYOK resolution. When set and the resolved
   * model has an official binding whose provider this studio has a key for, that
   * BYOK route is tried first (failing over to our pool on error).
   */
  ownerId?: string | null
}

export interface FailoverExecutionResult<T> {
  success: true
  result: T
  template: PlatformModelTemplate
  selectionReason: "direct" | "weighted" | "failover" | "global_last_resort" | "circuit_bypassed"
  attemptCount: number
  totalLatencyMs: number
  failedAttempts: FailedProviderAttempt[]
}

export interface FailoverExecutionError {
  success: false
  response: NextResponse
  failedAttempts: FailedProviderAttempt[]
}

export type FailoverExecutionOutcome<T> = FailoverExecutionResult<T> | FailoverExecutionError

// ============================================================================
// Helper to convert ModelType
// ============================================================================

function toFailoverModelType(type: ModelType): FailoverModelType {
  if (type === "chat") return "text"
  return type as FailoverModelType
}

// ============================================================================
// Core Failover Execution
// ============================================================================

/**
 * Execute an AI operation with full failover support
 *
 * This function wraps AI operations with circuit breaker, provider failover,
 * and global last resort capabilities.
 *
 * @param ctx - Failover context with game/user info
 * @param modelResolution - Initial model resolution result
 * @param executor - Function that performs the actual AI call
 * @param config - Failover configuration
 */
export async function executeWithFailoverWrapper<T>(
  ctx: FailoverContext,
  modelResolution: ModelResolutionSuccess,
  executor: (template: PlatformModelTemplate, abortSignal?: AbortSignal) => Promise<T>,
  config: FailoverConfig = {}
): Promise<FailoverExecutionOutcome<T>> {
  const maxAttempts = config.maxAttempts ?? 3
  const delayMs = config.delayMs ?? 500
  const enableCircuitBreaker = config.enableCircuitBreaker ?? true
  const enableGlobalLastResort = config.enableGlobalLastResort ?? true
  const failoverModelType = toFailoverModelType(ctx.modelType as ModelType)

  const failedAttempts: FailedProviderAttempt[] = []

  // -------------------------------------------------------------------------
  // 1. Check Circuit Breaker
  // -------------------------------------------------------------------------
  if (enableCircuitBreaker) {
    const circuitState = await getModelCircuitState(ctx.originalModel)

    if (circuitState === "open") {
      console.log(`[FAILOVER] Circuit OPEN for ${ctx.originalModel}, trying global last resort`)

      if (enableGlobalLastResort) {
        return await tryGlobalLastResort(
          ctx,
          failoverModelType,
          executor,
          failedAttempts
        )
      }

      return createNoFallbackError(ctx, failedAttempts)
    }

    if (circuitState === "half-open") {
      const canAttempt = await canAttemptHalfOpen(ctx.originalModel)
      if (!canAttempt) {
        console.log(`[FAILOVER] Circuit HALF-OPEN for ${ctx.originalModel}, max attempts reached`)

        if (enableGlobalLastResort) {
          return await tryGlobalLastResort(
            ctx,
            failoverModelType,
            executor,
            failedAttempts
          )
        }

        return createNoFallbackError(ctx, failedAttempts)
      }
      console.log(`[FAILOVER] Circuit HALF-OPEN for ${ctx.originalModel}, allowing test request`)
    }
  }

  // -------------------------------------------------------------------------
  // 2. Build template list for failover (BYOK first, then primary + alternatives)
  // -------------------------------------------------------------------------
  // BYOK: if this studio has a key for the model's official binding provider, try
  // it first. On any failure the loop continues to our normal bindings (fallback) —
  // UNLESS the key is exclusive, in which case it is the SOLE template (no fallback).
  const byok = await buildByokTemplate(modelResolution.template.model_name, ctx.ownerId)
  if (byok?.kind === "blocked") {
    // Exclusive key required but unusable (expired/undecryptable): fail closed.
    console.warn(`[FAILOVER] BYOK exclusive key unavailable for ${ctx.originalModel}; not falling back`)
    return {
      success: false,
      response: AIErrors.byokKeyUnavailable(ctx.requestId),
      failedAttempts,
    }
  }
  const templates =
    byok?.kind === "use"
      ? byok.exclusive
        ? [byok.template]
        : [byok.template, modelResolution.template, ...modelResolution.alternatives]
      : [modelResolution.template, ...modelResolution.alternatives]
  const usedTemplates = new Set<string>()

  // -------------------------------------------------------------------------
  // 3. Failover loop
  // -------------------------------------------------------------------------
  for (let attempt = 0; attempt < Math.min(maxAttempts, templates.length); attempt++) {
    // Check if request has already timed out
    if (isRequestTimedOut(ctx.startTime)) {
      console.warn(`[FAILOVER] Request timeout reached before attempt ${attempt + 1}`, { requestId: ctx.requestId })
      break
    }

    // Find next available template
    const template = templates.find((t) => !usedTemplates.has(t.id) && t.is_active)
    if (!template) {
      break // No more templates available
    }

    usedTemplates.add(template.id)
    const attemptStartTime = Date.now()

    // Create timeout controller for this attempt
    const timeout = createTimeoutController(ctx.startTime, `failover attempt #${attempt + 1}`)

    // Track which key was actually used for this attempt — non-pool path uses this for
    // outer-catch key failure attribution. Pool path does its own in-loop recording.
    let resolvedTemplate: PlatformModelTemplate = template

    try {
      // Check for simulated failure (testing mode)
      const simulation = await checkSimulatedFailure(template.id)
      if (simulation.shouldFail && simulation.error) {
        console.log(`[FAILOVER] Simulated failure for ${template.provider}`, {
          templateId: template.id,
          mode: simulation.config?.mode,
          requestId: ctx.requestId,
        })
        throw simulation.error
      }

      // Resolve + execute. Two paths:
      //   - Pool mode (template.api_key_pool === true): rotate through keys of the same provider
      //     on auth/rate_limit failures, up to MAX_POOL_ATTEMPTS, before giving up this template.
      //   - Exact ref: existing lazy-resolve + single executor call.
      // Pool branch assigns via break, non-pool branch assigns straight-line; if neither
      // assigns, control exits via throw. TS can't trace that, so use definite-assignment.
      let result!: Awaited<ReturnType<typeof executor>>

      if (template.api_key_pool === true) {
        const triedKeys: Set<string> = new Set()
        let poolError: unknown = null
        let poolSucceeded = false

        for (let poolAttempt = 0; poolAttempt < MAX_POOL_ATTEMPTS; poolAttempt++) {
          const pickKey = await selectKeyForProvider(template.provider, triedKeys)
          if (!pickKey) break
          triedKeys.add(pickKey)
          const attemptTemplate: PlatformModelTemplate = {
            ...template,
            api_key: pickKey,
            api_key_id: null,
          }
          try {
            result = await executor(attemptTemplate, timeout.signal)
            resolvedTemplate = attemptTemplate
            poolSucceeded = true
            break
          } catch (innerErr) {
            const innerClassified = classifyAIError(innerErr)
            const isKeyAttributable =
              innerClassified.code === ERROR_CODES.PROVIDER_AUTH_ERROR ||
              innerClassified.code === ERROR_CODES.PROVIDER_RATE_LIMIT
            if (isKeyAttributable) {
              // 30s in-memory skip so other concurrent requests avoid this key too.
              markProviderKeyFailed(pickKey)
            } else {
              // Not a key problem (provider 5xx / user 400 / moderation / etc.) — stop rotating,
              // bubble to the outer catch so template-level failover picks up.
              throw innerErr
            }
            poolError = innerErr
          }
        }

        if (!poolSucceeded) {
          throw poolError ?? new Error(`Pool exhausted for provider ${template.provider}`)
        }
      } else {
        if (!template.api_key) {
          resolvedTemplate = await resolveTemplateApiKey(template)
        }
        result = await executor(resolvedTemplate, timeout.signal)
      }

      timeout.cleanup()
      const latencyMs = Date.now() - attemptStartTime

      // Record success
      await recordProviderSuccess(template.id, latencyMs)
      if (enableCircuitBreaker) {
        await recordModelSuccess(ctx.originalModel)
      }

      console.log(
        `[FAILOVER] Success with ${template.provider} (${template.model_name}) in ${latencyMs}ms`,
        {
          attempt: attempt + 1,
          templateId: template.id,
          requestId: ctx.requestId,
        }
      )

      // Record failover event if we had failures
      if (failedAttempts.length > 0) {
        await recordFailoverEvent({
          requestId: ctx.requestId,
          gameId: ctx.gameId,
          originalModel: ctx.originalModel,
          actualModel: template.model_name,
          modelType: failoverModelType,
          eventType: "provider_failover",
          failedProviders: failedAttempts,
          success: true,
          totalAttempts: attempt + 1,
          totalLatencyMs: Date.now() - ctx.startTime,
        })
      }

      return {
        success: true,
        result,
        template,
        selectionReason: attempt === 0 ? modelResolution.selectionReason : "failover",
        attemptCount: attempt + 1,
        totalLatencyMs: Date.now() - ctx.startTime,
        failedAttempts,
      }
    } catch (error) {
      timeout.cleanup()
      const latencyMs = Date.now() - attemptStartTime
      const classified = classifyAIError(error)

      // Check if it's a timeout error
      const isTimeout = isTimeoutError(error)
      if (isTimeout) {
        classified.code = "TIMEOUT"
        classified.message = `Request timed out after ${latencyMs}ms`
        classified.isRetryable = !isRequestTimedOut(ctx.startTime)
      }

      console.error(`[FAILOVER] Attempt ${attempt + 1} failed:`, {
        templateId: template.id,
        provider: template.provider,
        modelName: template.model_name,
        errorCode: classified.code,
        errorMessage: classified.message,
        isRetryable: classified.isRetryable,
        isTimeout,
        latencyMs,
        requestId: ctx.requestId,
        originalError: JSON.stringify(error, Object.getOwnPropertyNames(error as object)),
        requestBody: ctx.requestBody ? JSON.stringify(ctx.requestBody) : undefined,
      })

      await recordProviderFailure(template.id)

      failedAttempts.push({
        templateId: template.id,
        provider: template.provider,
        modelName: template.model_name,
        error: classified.message,
        errorCode: classified.code,
        latencyMs,
        timestamp: Date.now(),
      })

      // Non-retryable errors: fail immediately
      if (!classified.isRetryable) {
        await recordFailureEvent(ctx, failoverModelType, failedAttempts)
        return createErrorResponse(ctx, error as Error, failedAttempts)
      }

      // Delay before next attempt
      if (delayMs > 0 && attempt < maxAttempts - 1) {
        await sleep(delayMs)
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4. All providers failed - record model-level failure
  // -------------------------------------------------------------------------
  if (enableCircuitBreaker) {
    const newState = await recordModelFailure(ctx.originalModel)
    if (newState === "open") {
      console.log(`[FAILOVER] Circuit breaker OPENED for model ${ctx.originalModel}`)

      await recordFailoverEvent({
        requestId: ctx.requestId,
        gameId: ctx.gameId,
        originalModel: ctx.originalModel,
        actualModel: ctx.originalModel,
        modelType: failoverModelType,
        eventType: "model_circuit_open",
        failedProviders: failedAttempts,
        success: false,
        totalAttempts: failedAttempts.length,
        totalLatencyMs: Date.now() - ctx.startTime,
      })
    }
  }

  // -------------------------------------------------------------------------
  // 5. Try Global Last Resort
  // -------------------------------------------------------------------------
  if (enableGlobalLastResort) {
    return await tryGlobalLastResort(
      ctx,
      failoverModelType,
      executor,
      failedAttempts
    )
  }

  await recordFailureEvent(ctx, failoverModelType, failedAttempts)
  return createAllFailedError(ctx, failedAttempts)
}

// ============================================================================
// Global Last Resort
// ============================================================================

async function tryGlobalLastResort<T>(
  ctx: FailoverContext,
  modelType: FailoverModelType,
  executor: (template: PlatformModelTemplate, abortSignal?: AbortSignal) => Promise<T>,
  previousFailures: FailedProviderAttempt[]
): Promise<FailoverExecutionOutcome<T>> {
  // Check if request has already timed out
  if (isRequestTimedOut(ctx.startTime)) {
    console.warn(`[FAILOVER] Request timeout reached before global last resort`, { requestId: ctx.requestId })

    await recordFailoverEvent({
      requestId: ctx.requestId,
      gameId: ctx.gameId,
      originalModel: ctx.originalModel,
      actualModel: ctx.originalModel,
      modelType,
      eventType: "all_failed",
      failedProviders: previousFailures,
      success: false,
      totalAttempts: previousFailures.length,
      totalLatencyMs: Date.now() - ctx.startTime,
    })

    return createAllFailedError(ctx, previousFailures)
  }

  const fallback = await getEffectiveFallback(ctx.originalModel, modelType)

  if (!fallback) {
    console.log(`[FAILOVER] No global last resort configured for type: ${modelType}`)

    await recordFailoverEvent({
      requestId: ctx.requestId,
      gameId: ctx.gameId,
      originalModel: ctx.originalModel,
      actualModel: ctx.originalModel,
      modelType,
      eventType: "all_failed",
      failedProviders: previousFailures,
      success: false,
      totalAttempts: previousFailures.length,
      totalLatencyMs: Date.now() - ctx.startTime,
    })

    return createNoFallbackError(ctx, previousFailures)
  }

  const { template: fallbackTemplate, source } = fallback
  console.log(
    `[FAILOVER] Trying ${source} fallback: ${fallbackTemplate.model_name} (${fallbackTemplate.provider})`
  )

  const attemptStartTime = Date.now()

  // Create timeout controller for global last resort
  const timeout = createTimeoutController(ctx.startTime, "global last resort")

  try {
    // Check for simulated failure (testing mode) - also applies to global last resort
    const simulation = await checkSimulatedFailure(fallbackTemplate.id)
    if (simulation.shouldFail && simulation.error) {
      console.log(`[FAILOVER] Simulated failure for global last resort ${fallbackTemplate.provider}`, {
        templateId: fallbackTemplate.id,
        mode: simulation.config?.mode,
        requestId: ctx.requestId,
      })
      throw simulation.error
    }

    const result = await executor(fallbackTemplate, timeout.signal)
    timeout.cleanup()
    const latencyMs = Date.now() - attemptStartTime

    await recordProviderSuccess(fallbackTemplate.id, latencyMs)

    await recordFailoverEvent({
      requestId: ctx.requestId,
      gameId: ctx.gameId,
      originalModel: ctx.originalModel,
      actualModel: fallbackTemplate.model_name,
      modelType,
      eventType: "global_last_resort",
      failedProviders: previousFailures,
      success: true,
      totalAttempts: previousFailures.length + 1,
      totalLatencyMs: Date.now() - ctx.startTime,
    })

    console.log(`[FAILOVER] Global last resort SUCCESS: ${fallbackTemplate.model_name}`)

    return {
      success: true,
      result,
      template: fallbackTemplate,
      selectionReason: "global_last_resort",
      attemptCount: previousFailures.length + 1,
      totalLatencyMs: Date.now() - ctx.startTime,
      failedAttempts: previousFailures,
    }
  } catch (error) {
    timeout.cleanup()
    const latencyMs = Date.now() - attemptStartTime
    const classified = classifyAIError(error)

    const isTimeout = isTimeoutError(error)
    if (isTimeout) {
      classified.code = "TIMEOUT"
      classified.message = `Global last resort timed out after ${latencyMs}ms`
    }

    console.error(`[FAILOVER] Global last resort FAILED: ${fallbackTemplate.model_name}`, {
      templateId: fallbackTemplate.id,
      provider: fallbackTemplate.provider,
      errorCode: classified.code,
      errorMessage: classified.message,
      isTimeout,
      latencyMs,
      requestId: ctx.requestId,
      originalError: JSON.stringify(error, Object.getOwnPropertyNames(error as object)),
      requestBody: ctx.requestBody ? JSON.stringify(ctx.requestBody) : undefined,
    })

    await recordProviderFailure(fallbackTemplate.id)

    const allFailures: FailedProviderAttempt[] = [
      ...previousFailures,
      {
        templateId: fallbackTemplate.id,
        provider: fallbackTemplate.provider,
        modelName: fallbackTemplate.model_name,
        error: classified.message,
        errorCode: classified.code,
        latencyMs,
        timestamp: Date.now(),
      },
    ]

    await recordFailoverEvent({
      requestId: ctx.requestId,
      gameId: ctx.gameId,
      originalModel: ctx.originalModel,
      actualModel: fallbackTemplate.model_name,
      modelType,
      eventType: "all_failed",
      failedProviders: allFailures,
      success: false,
      totalAttempts: allFailures.length,
      totalLatencyMs: Date.now() - ctx.startTime,
    })

    await captureApiError(
      new Error(`All providers failed for model: ${ctx.originalModel} (including global last resort: ${fallbackTemplate.model_name})`),
      "failover",
      "all_failed_with_last_resort",
      {
        requestId: ctx.requestId,
        gameId: ctx.gameId,
        model: ctx.originalModel,
        lastResortModel: fallbackTemplate.model_name,
        modelType,
        totalAttempts: allFailures.length,
        totalLatencyMs: Date.now() - ctx.startTime,
        failedProviders: allFailures.map((a) => ({
          provider: a.provider,
          errorCode: a.errorCode,
          error: a.error,
          latencyMs: a.latencyMs,
        })),
      }
    )

    return createAllFailedError(ctx, allFailures)
  }
}

// ============================================================================
// Error Response Helpers
// ============================================================================

async function recordFailureEvent(
  ctx: FailoverContext,
  modelType: FailoverModelType,
  failedAttempts: FailedProviderAttempt[]
): Promise<void> {
  await recordFailoverEvent({
    requestId: ctx.requestId,
    gameId: ctx.gameId,
    originalModel: ctx.originalModel,
    actualModel: ctx.originalModel,
    modelType,
    eventType: "all_failed",
    failedProviders: failedAttempts,
    success: false,
    totalAttempts: failedAttempts.length,
    totalLatencyMs: Date.now() - ctx.startTime,
  })

  await captureApiError(
    new Error(`All providers failed for model: ${ctx.originalModel}`),
    "failover",
    "all_failed",
    {
      requestId: ctx.requestId,
      gameId: ctx.gameId,
      model: ctx.originalModel,
      modelType,
      totalAttempts: failedAttempts.length,
      totalLatencyMs: Date.now() - ctx.startTime,
      failedProviders: failedAttempts.map((a) => ({
        provider: a.provider,
        errorCode: a.errorCode,
        error: a.error,
        latencyMs: a.latencyMs,
      })),
    }
  )
}

function createErrorResponse(
  ctx: FailoverContext,
  error: Error,
  failedAttempts: FailedProviderAttempt[]
): FailoverExecutionError {
  return {
    success: false,
    response: AIErrors.internal(ctx.requestId),
    failedAttempts,
  }
}

function createNoFallbackError(
  ctx: FailoverContext,
  failedAttempts: FailedProviderAttempt[]
): FailoverExecutionError {
  return {
    success: false,
    response: AIErrors.allProvidersFailed(ctx.requestId),
    failedAttempts,
  }
}

function createAllFailedError(
  ctx: FailoverContext,
  failedAttempts: FailedProviderAttempt[]
): FailoverExecutionError {
  return {
    success: false,
    response: AIErrors.allProvidersFailed(ctx.requestId),
    failedAttempts,
  }
}

// ============================================================================
// Streaming Support
// ============================================================================

/**
 * Create an executor wrapper for streaming responses
 *
 * For streaming, the executor should return a stream result, and errors
 * are handled via the onError callback. This wrapper helps integrate
 * failover with streaming by:
 * 1. Checking circuit breaker before starting
 * 2. Providing error context for the onError handler
 * 3. Recording events based on stream outcome
 */
export interface StreamFailoverContext extends FailoverContext {
  onProviderSwitch?: (from: PlatformModelTemplate, to: PlatformModelTemplate) => void
}

export function createStreamErrorHandler(
  ctx: StreamFailoverContext,
  template: PlatformModelTemplate,
  failedAttempts: FailedProviderAttempt[]
) {
  return async (error: { error: Error }) => {
    const classified = classifyAIError(error.error)

    console.error(`[FAILOVER-STREAM] Error in ${template.model_name}:`, {
      code: classified.code,
      message: classified.message,
      requestId: ctx.requestId,
    })

    await recordProviderFailure(template.id)

    failedAttempts.push({
      templateId: template.id,
      provider: template.provider,
      modelName: template.model_name,
      error: classified.message,
      errorCode: classified.code,
      latencyMs: Date.now() - ctx.startTime,
      timestamp: Date.now(),
    })

    // Record failure event
    await recordFailoverEvent({
      requestId: ctx.requestId,
      gameId: ctx.gameId,
      originalModel: ctx.originalModel,
      actualModel: template.model_name,
      modelType: toFailoverModelType(ctx.modelType as ModelType),
      eventType: "all_failed",
      failedProviders: failedAttempts,
      success: false,
      totalAttempts: failedAttempts.length,
      totalLatencyMs: Date.now() - ctx.startTime,
    })
  }
}

/**
 * Create a success handler for streaming that records the event
 */
export function createStreamSuccessHandler(
  ctx: StreamFailoverContext,
  template: PlatformModelTemplate,
  failedAttempts: FailedProviderAttempt[]
) {
  return async (latencyMs: number) => {
    await recordProviderSuccess(template.id, latencyMs)

    if (failedAttempts.length > 0) {
      await recordFailoverEvent({
        requestId: ctx.requestId,
        gameId: ctx.gameId,
        originalModel: ctx.originalModel,
        actualModel: template.model_name,
        modelType: toFailoverModelType(ctx.modelType as ModelType),
        eventType: "provider_failover",
        failedProviders: failedAttempts,
        success: true,
        totalAttempts: failedAttempts.length + 1,
        totalLatencyMs: latencyMs,
      })
    }
  }
}

// ============================================================================
// Utilities
// ============================================================================

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Check if a model's circuit is open (for pre-flight checks)
 */
export async function shouldBypassModel(modelName: string): Promise<boolean> {
  return await isModelCircuitOpen(modelName)
}

/**
 * Get the fallback template for a model (for pre-flight checks)
 */
export async function getFallbackTemplate(
  modelName: string,
  modelType: ModelType
): Promise<PlatformModelTemplate | null> {
  const fallback = await getEffectiveFallback(modelName, toFailoverModelType(modelType))
  return fallback?.template ?? null
}
