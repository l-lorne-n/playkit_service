/**
 * Circuit Breaker for AI Model Failover
 *
 * Implements the circuit breaker pattern using Redis:
 * - CLOSED: Normal operation, failures tracked
 * - OPEN: Circuit tripped, all requests bypass to globalLastResort
 * - HALF-OPEN: Testing if service has recovered
 *
 * State Machine:
 *     ┌─────────────────────────────────────┐
 *     │                                     │
 *     ▼                                     │
 *  ┌────────┐   failures >= threshold   ┌────────┐
 *  │ CLOSED │ ─────────────────────────▶│  OPEN  │
 *  │        │                           │        │
 *  └────────┘                           └────────┘
 *      ▲                                     │
 *      │                                     │ timeout expired
 *      │                                     ▼
 *      │    success                    ┌───────────┐
 *      └───────────────────────────────│ HALF-OPEN │
 *                                      │           │
 *               failure ──────────────▶└───────────┘
 *                       (back to OPEN)
 */

import { getRedis } from "@playkit/common/redis"
import { emitCircuitEvent } from "@playkit/observe"

// ============================================================================
// Types
// ============================================================================

export type CircuitState = "closed" | "open" | "half-open"

export interface CircuitBreakerConfig {
  failureThreshold: number // Number of failures to trip circuit (default: 5)
  resetTimeoutMs: number // Time in OPEN before transitioning to HALF-OPEN (default: 60000)
  halfOpenMaxAttempts: number // Max test requests in HALF-OPEN (default: 1)
}

export interface CircuitStatus {
  state: CircuitState
  failures: number
  lastFailure: number | null
  openedAt: number | null
  halfOpenAttempts: number
}

// ============================================================================
// Redis Keys
// ============================================================================

const CIRCUIT_PREFIX = "circuit:model"
const CIRCUIT_KEY_TTL = 86400 // 24 hours — prevents stale keys from accumulating
const CONFIG_KEY = "circuit:config"

function getStateKey(modelName: string): string {
  return `${CIRCUIT_PREFIX}:${modelName}:state`
}

function getFailuresKey(modelName: string): string {
  return `${CIRCUIT_PREFIX}:${modelName}:failures`
}

function getLastFailureKey(modelName: string): string {
  return `${CIRCUIT_PREFIX}:${modelName}:last_failure`
}

function getOpenedAtKey(modelName: string): string {
  return `${CIRCUIT_PREFIX}:${modelName}:opened_at`
}

function getHalfOpenAttemptsKey(modelName: string): string {
  return `${CIRCUIT_PREFIX}:${modelName}:half_open_attempts`
}

// ============================================================================
// Configuration
// ============================================================================

const DEFAULT_CONFIG: CircuitBreakerConfig = {
  failureThreshold: 5,
  resetTimeoutMs: 60000, // 1 minute
  halfOpenMaxAttempts: 1,
}

let cachedConfig: CircuitBreakerConfig | null = null
let configLastFetched = 0
const CONFIG_CACHE_TTL = 60000 // Cache config for 1 minute

/**
 * Get circuit breaker configuration
 * First tries Redis, falls back to defaults
 */
export async function getCircuitBreakerConfig(): Promise<CircuitBreakerConfig> {
  const now = Date.now()

  // Return cached config if fresh
  if (cachedConfig && now - configLastFetched < CONFIG_CACHE_TTL) {
    return cachedConfig
  }

  try {
    const redis = getRedis()
    const configStr = await redis.get(CONFIG_KEY)

    if (configStr) {
      const parsed = JSON.parse(configStr)
      cachedConfig = {
        failureThreshold: parsed.failure_threshold ?? DEFAULT_CONFIG.failureThreshold,
        resetTimeoutMs: parsed.reset_timeout_ms ?? DEFAULT_CONFIG.resetTimeoutMs,
        halfOpenMaxAttempts: parsed.half_open_max_attempts ?? DEFAULT_CONFIG.halfOpenMaxAttempts,
      }
    } else {
      cachedConfig = DEFAULT_CONFIG
    }

    configLastFetched = now
    return cachedConfig
  } catch (error) {
    console.error("[CIRCUIT-BREAKER] Failed to get config from Redis:", error)
    return cachedConfig ?? DEFAULT_CONFIG
  }
}

/**
 * Update circuit breaker configuration in Redis
 */
export async function setCircuitBreakerConfig(config: Partial<CircuitBreakerConfig>): Promise<void> {
  const redis = getRedis()
  const current = await getCircuitBreakerConfig()
  const updated = { ...current, ...config }

  await redis.set(
    CONFIG_KEY,
    JSON.stringify({
      failure_threshold: updated.failureThreshold,
      reset_timeout_ms: updated.resetTimeoutMs,
      half_open_max_attempts: updated.halfOpenMaxAttempts,
    })
  )

  // Invalidate cache
  cachedConfig = null
  configLastFetched = 0
}

// ============================================================================
// Core Circuit Breaker Functions
// ============================================================================

/**
 * Get the current circuit state for a model
 * Also handles automatic transition from OPEN to HALF-OPEN after timeout
 */
export async function getModelCircuitState(modelName: string): Promise<CircuitState> {
  try {
    const redis = getRedis()
    const config = await getCircuitBreakerConfig()

    const [stateStr, openedAtStr] = await Promise.all([
      redis.get(getStateKey(modelName)),
      redis.get(getOpenedAtKey(modelName)),
    ])

    const state = (stateStr as CircuitState) || "closed"

    // Check for automatic OPEN -> HALF-OPEN transition
    if (state === "open" && openedAtStr) {
      const openedAt = parseInt(openedAtStr, 10)
      const elapsed = Date.now() - openedAt

      if (elapsed >= config.resetTimeoutMs) {
        // Transition to HALF-OPEN
        await redis.set(getStateKey(modelName), "half-open", "EX", CIRCUIT_KEY_TTL)
        await redis.set(getHalfOpenAttemptsKey(modelName), "0", "EX", CIRCUIT_KEY_TTL)
        console.log(`[CIRCUIT-BREAKER] ${modelName}: OPEN -> HALF-OPEN (timeout expired)`)
        return "half-open"
      }
    }

    return state
  } catch (error) {
    console.error("[CIRCUIT-BREAKER] Failed to get circuit state:", error)
    return "closed" // Fail open - allow requests if Redis fails
  }
}

/**
 * Get full circuit status for a model
 */
export async function getModelCircuitStatus(modelName: string): Promise<CircuitStatus> {
  try {
    const redis = getRedis()

    const [stateStr, failuresStr, lastFailureStr, openedAtStr, halfOpenAttemptsStr] = await Promise.all([
      redis.get(getStateKey(modelName)),
      redis.get(getFailuresKey(modelName)),
      redis.get(getLastFailureKey(modelName)),
      redis.get(getOpenedAtKey(modelName)),
      redis.get(getHalfOpenAttemptsKey(modelName)),
    ])

    return {
      state: (stateStr as CircuitState) || "closed",
      failures: failuresStr ? parseInt(failuresStr, 10) : 0,
      lastFailure: lastFailureStr ? parseInt(lastFailureStr, 10) : null,
      openedAt: openedAtStr ? parseInt(openedAtStr, 10) : null,
      halfOpenAttempts: halfOpenAttemptsStr ? parseInt(halfOpenAttemptsStr, 10) : 0,
    }
  } catch (error) {
    console.error("[CIRCUIT-BREAKER] Failed to get circuit status:", error)
    return {
      state: "closed",
      failures: 0,
      lastFailure: null,
      openedAt: null,
      halfOpenAttempts: 0,
    }
  }
}

/**
 * Check if model circuit is open (should bypass to globalLastResort)
 */
export async function isModelCircuitOpen(modelName: string): Promise<boolean> {
  const state = await getModelCircuitState(modelName)
  return state === "open"
}

/**
 * Record a model failure
 * Increments failure count and may trip circuit to OPEN
 *
 * @returns The new circuit state after recording failure
 */
export async function recordModelFailure(modelName: string): Promise<CircuitState> {
  try {
    const redis = getRedis()
    const config = await getCircuitBreakerConfig()
    const currentState = await getModelCircuitState(modelName)

    if (currentState === "half-open") {
      // Failure in HALF-OPEN -> back to OPEN
      await redis.set(getStateKey(modelName), "open", "EX", CIRCUIT_KEY_TTL)
      await redis.set(getOpenedAtKey(modelName), Date.now().toString(), "EX", CIRCUIT_KEY_TTL)
      await redis.set(getHalfOpenAttemptsKey(modelName), "0", "EX", CIRCUIT_KEY_TTL)
      console.log(`[CIRCUIT-BREAKER] ${modelName}: HALF-OPEN -> OPEN (test request failed)`)
      emitCircuitEvent({ type: "circuit_state_change", model: modelName, from: "HALF-OPEN", to: "OPEN", reason: "test request failed", timestamp: Date.now() }).catch(console.error)
      return "open"
    }

    // In CLOSED state, increment failures
    const pipeline = redis.pipeline()
    pipeline.incr(getFailuresKey(modelName))
    pipeline.set(getLastFailureKey(modelName), Date.now().toString())
    // Set TTL on failure keys (double the reset timeout to allow natural expiry)
    const ttlSeconds = Math.ceil((config.resetTimeoutMs * 2) / 1000)
    pipeline.expire(getFailuresKey(modelName), ttlSeconds)
    pipeline.expire(getLastFailureKey(modelName), ttlSeconds)

    const results = await pipeline.exec()
    const newFailures = results?.[0]?.[1] as number

    // Check if we should trip the circuit
    if (newFailures >= config.failureThreshold) {
      await redis.set(getStateKey(modelName), "open")
      await redis.set(getOpenedAtKey(modelName), Date.now().toString())
      console.log(`[CIRCUIT-BREAKER] ${modelName}: CLOSED -> OPEN (${newFailures} failures)`)
      emitCircuitEvent({ type: "circuit_state_change", model: modelName, from: "CLOSED", to: "OPEN", reason: `${newFailures} consecutive failures`, timestamp: Date.now() }).catch(console.error)
      return "open"
    }

    return "closed"
  } catch (error) {
    console.error("[CIRCUIT-BREAKER] Failed to record failure:", error)
    return "closed"
  }
}

/**
 * Record a model success
 * Resets failure count and may transition HALF-OPEN -> CLOSED
 */
export async function recordModelSuccess(modelName: string): Promise<void> {
  try {
    const redis = getRedis()
    const currentState = await getModelCircuitState(modelName)

    if (currentState === "half-open") {
      // Success in HALF-OPEN -> CLOSED (recovered!)
      const pipeline = redis.pipeline()
      pipeline.set(getStateKey(modelName), "closed", "EX", CIRCUIT_KEY_TTL)
      pipeline.del(getFailuresKey(modelName))
      pipeline.del(getLastFailureKey(modelName))
      pipeline.del(getOpenedAtKey(modelName))
      pipeline.del(getHalfOpenAttemptsKey(modelName))
      await pipeline.exec()
      console.log(`[CIRCUIT-BREAKER] ${modelName}: HALF-OPEN -> CLOSED (recovered)`)
      emitCircuitEvent({ type: "circuit_state_change", model: modelName, from: "HALF-OPEN", to: "CLOSED", reason: "recovered", timestamp: Date.now() }).catch(console.error)
      return
    }

    // In CLOSED state, reset failures on success
    await redis.del(getFailuresKey(modelName))
  } catch (error) {
    console.error("[CIRCUIT-BREAKER] Failed to record success:", error)
  }
}

/**
 * Manually reset a circuit to CLOSED state
 * Used by admin to force-reset a circuit
 */
export async function resetModelCircuit(modelName: string): Promise<void> {
  try {
    const redis = getRedis()
    const pipeline = redis.pipeline()
    pipeline.set(getStateKey(modelName), "closed", "EX", CIRCUIT_KEY_TTL)
    pipeline.del(getFailuresKey(modelName))
    pipeline.del(getLastFailureKey(modelName))
    pipeline.del(getOpenedAtKey(modelName))
    pipeline.del(getHalfOpenAttemptsKey(modelName))
    await pipeline.exec()
    console.log(`[CIRCUIT-BREAKER] ${modelName}: Manually reset to CLOSED`)
  } catch (error) {
    console.error("[CIRCUIT-BREAKER] Failed to reset circuit:", error)
    throw error
  }
}

/**
 * Get list of all models with open circuits
 */
export async function getOpenCircuits(): Promise<string[]> {
  try {
    const redis = getRedis()
    const pattern = `${CIRCUIT_PREFIX}:*:state`
    const keys = await redis.keys(pattern)

    const openModels: string[] = []

    for (const key of keys) {
      const state = await redis.get(key)
      if (state === "open" || state === "half-open") {
        // Extract model name from key
        const modelName = key.replace(`${CIRCUIT_PREFIX}:`, "").replace(":state", "")
        openModels.push(modelName)
      }
    }

    return openModels
  } catch (error) {
    console.error("[CIRCUIT-BREAKER] Failed to get open circuits:", error)
    return []
  }
}

/**
 * Increment and check half-open attempt count
 * Used to limit test requests in HALF-OPEN state
 *
 * @returns true if this attempt is allowed, false if max attempts exceeded
 */
export async function canAttemptHalfOpen(modelName: string): Promise<boolean> {
  try {
    const redis = getRedis()
    const config = await getCircuitBreakerConfig()

    const currentState = await getModelCircuitState(modelName)
    if (currentState !== "half-open") {
      return true // Not in half-open, allow attempt
    }

    const attempts = await redis.incr(getHalfOpenAttemptsKey(modelName))
    return attempts <= config.halfOpenMaxAttempts
  } catch (error) {
    console.error("[CIRCUIT-BREAKER] Failed to check half-open attempt:", error)
    return true // Fail open
  }
}

// ============================================================================
// Bulk Operations
// ============================================================================

/**
 * Get circuit status for multiple models
 */
export async function getMultipleCircuitStatus(
  modelNames: string[]
): Promise<Record<string, CircuitStatus>> {
  const result: Record<string, CircuitStatus> = {}

  await Promise.all(
    modelNames.map(async (modelName) => {
      result[modelName] = await getModelCircuitStatus(modelName)
    })
  )

  return result
}

/**
 * Reset all circuits (admin emergency reset)
 */
export async function resetAllCircuits(): Promise<number> {
  try {
    const redis = getRedis()
    const pattern = `${CIRCUIT_PREFIX}:*`
    const keys = await redis.keys(pattern)

    if (keys.length === 0) {
      return 0
    }

    await redis.del(...keys)
    console.log(`[CIRCUIT-BREAKER] Reset all circuits (${keys.length} keys deleted)`)
    return keys.length
  } catch (error) {
    console.error("[CIRCUIT-BREAKER] Failed to reset all circuits:", error)
    throw error
  }
}
