/**
 * Provider Failure Simulation
 *
 * Enables admins to simulate provider failures for testing
 * circuit breaker and failover behavior.
 *
 * Features:
 * - Redis-based (temporary, no DB persistence)
 * - Preset duration options: once, 5min, 10min, 60min
 * - Triggers real circuit breaker behavior
 * - Clear logging with [SIMULATION] prefix
 */

import { getRedis } from "@playkit/common/redis"

// ============================================================================
// Types
// ============================================================================

export type SimulationMode = "once" | "5min" | "10min" | "60min"

// What kind of error the simulation emits. Defaults to "server" for backward compatibility.
// "auth" / "rate_limit" are key-attributable and will increment provider_keys.consecutive_errors.
export type SimulatedErrorType = "server" | "auth" | "rate_limit"

export interface ProviderSimulationConfig {
  templateId: string
  mode: SimulationMode
  errorType: SimulatedErrorType
  createdAt: number
  expiresAt: number | null // null for "once" mode
  remainingCount: number | null // for "once" mode, starts at 1
  createdBy?: string
}

export interface SimulatedError extends Error {
  isSimulated: true
  simulatedType: SimulatedErrorType
}

// ============================================================================
// Constants
// ============================================================================

const SIMULATION_PREFIX = "simulation:provider"
const ACTIVE_SET_KEY = "simulation:active_providers"

// Duration in seconds for each mode
const MODE_DURATIONS: Record<SimulationMode, number | null> = {
  once: null, // No TTL, removed after first failure
  "5min": 5 * 60,
  "10min": 10 * 60,
  "60min": 60 * 60,
}

// ============================================================================
// Redis Key Helpers
// ============================================================================

function getSimulationKey(templateId: string, field: string): string {
  return `${SIMULATION_PREFIX}:${templateId}:${field}`
}

// ============================================================================
// Core Functions
// ============================================================================

/**
 * Check if simulation is enabled for a provider
 */
export async function isSimulationEnabled(templateId: string): Promise<boolean> {
  const redis = getRedis()
  const enabled = await redis.get(getSimulationKey(templateId, "enabled"))
  return enabled === "1"
}

/**
 * Get simulation config for a provider
 */
export async function getSimulationConfig(
  templateId: string
): Promise<ProviderSimulationConfig | null> {
  const redis = getRedis()

  const [enabled, mode, errorType, createdAt, expiresAt, remainingCount, createdBy] =
    await Promise.all([
      redis.get(getSimulationKey(templateId, "enabled")),
      redis.get(getSimulationKey(templateId, "mode")),
      redis.get(getSimulationKey(templateId, "error_type")),
      redis.get(getSimulationKey(templateId, "created_at")),
      redis.get(getSimulationKey(templateId, "expires_at")),
      redis.get(getSimulationKey(templateId, "remaining_count")),
      redis.get(getSimulationKey(templateId, "created_by")),
    ])

  if (enabled !== "1") {
    return null
  }

  return {
    templateId,
    mode: (mode as SimulationMode) || "once",
    errorType: (errorType as SimulatedErrorType) || "server",
    createdAt: parseInt(createdAt || "0", 10),
    expiresAt: expiresAt ? parseInt(expiresAt, 10) : null,
    remainingCount: remainingCount ? parseInt(remainingCount, 10) : null,
    createdBy: createdBy || undefined,
  }
}

/**
 * Enable simulation for a provider
 */
export async function enableSimulation(
  templateId: string,
  mode: SimulationMode,
  createdBy?: string,
  errorType: SimulatedErrorType = "server"
): Promise<ProviderSimulationConfig> {
  const redis = getRedis()
  const now = Date.now()
  const ttlSeconds = MODE_DURATIONS[mode]

  const pipeline = redis.pipeline()

  if (ttlSeconds) {
    // Time-based simulation (5min, 10min, 60min)
    const expiresAt = now + ttlSeconds * 1000

    pipeline.set(getSimulationKey(templateId, "enabled"), "1", "EX", ttlSeconds)
    pipeline.set(getSimulationKey(templateId, "mode"), mode, "EX", ttlSeconds)
    pipeline.set(getSimulationKey(templateId, "error_type"), errorType, "EX", ttlSeconds)
    pipeline.set(
      getSimulationKey(templateId, "created_at"),
      now.toString(),
      "EX",
      ttlSeconds
    )
    pipeline.set(
      getSimulationKey(templateId, "expires_at"),
      expiresAt.toString(),
      "EX",
      ttlSeconds
    )

    if (createdBy) {
      pipeline.set(
        getSimulationKey(templateId, "created_by"),
        createdBy,
        "EX",
        ttlSeconds
      )
    }
  } else {
    // "once" mode - no TTL, but track remaining count
    // Use a long TTL (24h) as safety net
    const safetyTtl = 24 * 60 * 60

    pipeline.set(
      getSimulationKey(templateId, "enabled"),
      "1",
      "EX",
      safetyTtl
    )
    pipeline.set(getSimulationKey(templateId, "mode"), mode, "EX", safetyTtl)
    pipeline.set(getSimulationKey(templateId, "error_type"), errorType, "EX", safetyTtl)
    pipeline.set(
      getSimulationKey(templateId, "created_at"),
      now.toString(),
      "EX",
      safetyTtl
    )
    pipeline.set(
      getSimulationKey(templateId, "remaining_count"),
      "1",
      "EX",
      safetyTtl
    )

    if (createdBy) {
      pipeline.set(
        getSimulationKey(templateId, "created_by"),
        createdBy,
        "EX",
        safetyTtl
      )
    }
  }

  // Add to active set
  pipeline.sadd(ACTIVE_SET_KEY, templateId)

  await pipeline.exec()

  console.log(`[SIMULATION] Enabled for template ${templateId}`, {
    mode,
    errorType,
    ttlSeconds,
    createdBy,
  })

  return {
    templateId,
    mode,
    errorType,
    createdAt: now,
    expiresAt: ttlSeconds ? now + ttlSeconds * 1000 : null,
    remainingCount: mode === "once" ? 1 : null,
    createdBy,
  }
}

/**
 * Disable simulation for a provider
 */
export async function disableSimulation(templateId: string): Promise<void> {
  const redis = getRedis()

  const pipeline = redis.pipeline()
  pipeline.del(getSimulationKey(templateId, "enabled"))
  pipeline.del(getSimulationKey(templateId, "mode"))
  pipeline.del(getSimulationKey(templateId, "error_type"))
  pipeline.del(getSimulationKey(templateId, "created_at"))
  pipeline.del(getSimulationKey(templateId, "expires_at"))
  pipeline.del(getSimulationKey(templateId, "remaining_count"))
  pipeline.del(getSimulationKey(templateId, "created_by"))
  pipeline.srem(ACTIVE_SET_KEY, templateId)

  await pipeline.exec()

  console.log(`[SIMULATION] Disabled for template ${templateId}`)
}

/**
 * Get all active simulations
 */
export async function getAllActiveSimulations(): Promise<
  ProviderSimulationConfig[]
> {
  const redis = getRedis()

  // Get all template IDs with active simulation
  const templateIds = await redis.smembers(ACTIVE_SET_KEY)

  if (templateIds.length === 0) {
    return []
  }

  // Fetch configs for all, filter out expired/disabled
  const configs = await Promise.all(
    templateIds.map((id) => getSimulationConfig(id))
  )

  // Clean up stale entries from the set
  const validConfigs: ProviderSimulationConfig[] = []
  const staleIds: string[] = []

  for (let i = 0; i < templateIds.length; i++) {
    if (configs[i]) {
      validConfigs.push(configs[i]!)
    } else {
      staleIds.push(templateIds[i])
    }
  }

  // Remove stale IDs from set
  if (staleIds.length > 0) {
    await redis.srem(ACTIVE_SET_KEY, ...staleIds)
  }

  return validConfigs
}

/**
 * Clear all simulations
 */
export async function clearAllSimulations(): Promise<number> {
  const redis = getRedis()

  const templateIds = await redis.smembers(ACTIVE_SET_KEY)

  if (templateIds.length === 0) {
    return 0
  }

  // Disable each one
  await Promise.all(templateIds.map((id) => disableSimulation(id)))

  console.log(
    `[SIMULATION] Cleared all simulations (${templateIds.length} providers)`
  )

  return templateIds.length
}

/**
 * Check if request should fail based on simulation config
 * Returns the simulated error or null if request should proceed
 *
 * Optimized: first checks only the "enabled" key (1 Redis GET).
 * Only reads the full config (5 more GETs) if simulation is enabled.
 *
 * For "once" mode: decrements counter and disables if counter reaches 0
 */
export async function checkSimulatedFailure(templateId: string): Promise<{
  shouldFail: boolean
  error?: SimulatedError
  config?: ProviderSimulationConfig
}> {
  // Fast path: check if simulation is enabled (1 Redis GET instead of 6)
  const enabled = await isSimulationEnabled(templateId)
  if (!enabled) {
    return { shouldFail: false }
  }

  // Simulation is enabled — read full config
  const config = await getSimulationConfig(templateId)

  if (!config) {
    return { shouldFail: false }
  }

  // For "once" mode, decrement counter and disable if 0
  if (config.mode === "once" && config.remainingCount !== null) {
    const redis = getRedis()
    const newCount = await redis.decr(
      getSimulationKey(templateId, "remaining_count")
    )

    if (newCount < 0) {
      // Already used up, should not fail
      await disableSimulation(templateId)
      return { shouldFail: false }
    }

    // Will fail this time, then disable
    if (newCount === 0) {
      // Schedule cleanup (don't await to avoid blocking)
      disableSimulation(templateId).catch((err) =>
        console.error("[SIMULATION] Failed to cleanup 'once' simulation:", err)
      )
    }
  }

  // Generate simulated error
  const error = createSimulatedError(config.errorType)

  console.log(`[SIMULATION] Triggering simulated failure`, {
    templateId,
    mode: config.mode,
    errorType: config.errorType,
  })

  return { shouldFail: true, error, config }
}

// ============================================================================
// Error Factory
// ============================================================================

function createSimulatedError(errorType: SimulatedErrorType = "server"): SimulatedError {
  let message: string
  switch (errorType) {
    case "auth":
      message = "[SIMULATED] 401 Unauthorized - invalid api key (simulation test)"
      break
    case "rate_limit":
      message = "[SIMULATED] 429 Too Many Requests - rate limit exceeded (simulation test)"
      break
    case "server":
    default:
      message = "[SIMULATED] 502 Bad Gateway - Provider unavailable (simulation test)"
      break
  }
  const error = new Error(message) as SimulatedError
  error.name = "SimulatedProviderError"
  error.isSimulated = true
  error.simulatedType = errorType

  return error
}

/**
 * Check if an error is a simulated error
 */
export function isSimulatedError(error: unknown): error is SimulatedError {
  return (
    error instanceof Error &&
    "isSimulated" in error &&
    (error as SimulatedError).isSimulated === true
  )
}

// ============================================================================
// Helper for display
// ============================================================================

export function getSimulationModeLabel(mode: SimulationMode): string {
  switch (mode) {
    case "once":
      return "Once"
    case "5min":
      return "5 minutes"
    case "10min":
      return "10 minutes"
    case "60min":
      return "60 minutes"
    default:
      return mode
  }
}
