import { getRedis } from "@playkit/common/redis"

// ---- In-memory fallback when Redis is unavailable ----

/** Per-key timestamp list for in-memory rate limiting */
const memoryStore = new Map<string, number[]>()

/** Evict stale entries periodically to prevent memory leak */
const MEMORY_CLEANUP_INTERVAL_MS = 120_000
let lastCleanup = Date.now()

function cleanupMemoryStore(windowMs: number): void {
  const now = Date.now()
  if (now - lastCleanup < MEMORY_CLEANUP_INTERVAL_MS) return
  lastCleanup = now
  for (const [key, timestamps] of memoryStore) {
    const filtered = timestamps.filter(t => t > now - windowMs)
    if (filtered.length === 0) {
      memoryStore.delete(key)
    } else {
      memoryStore.set(key, filtered)
    }
  }
}

function checkMemoryRateLimit(
  key: string,
  limitRpm: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds?: number } {
  const now = Date.now()
  cleanupMemoryStore(windowMs)

  const timestamps = memoryStore.get(key) ?? []
  // Remove entries outside the window
  const valid = timestamps.filter(t => t > now - windowMs)

  if (valid.length >= limitRpm) {
    const oldest = valid[0]
    const retryAfterMs = oldest + windowMs - now
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(Math.max(retryAfterMs, 1000) / 1000),
    }
  }

  valid.push(now)
  memoryStore.set(key, valid)
  return { allowed: true }
}

// ---- Public API ----

/**
 * Sliding window rate limiter using Redis with in-memory fallback.
 * Returns whether the request is allowed and retry-after info.
 * Falls back to per-process in-memory counter if Redis is unavailable.
 */
export async function checkRateLimit(
  gameId: string,
  slug: string,
  callerId: string,
  limitRpm: number
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  const key = `mb:rl:${gameId}:${slug}:${callerId}`
  const windowMs = 60_000 // 1 minute

  try {
    const redis = getRedis()
    const now = Date.now()

    // Remove old entries outside the window
    await redis.zremrangebyscore(key, 0, now - windowMs)

    // Count current entries
    const count = await redis.zcard(key)

    if (count >= limitRpm) {
      // Get the oldest entry to calculate retry-after
      const oldest = await redis.zrange(key, 0, 0, 'WITHSCORES')
      const oldestTimestamp = oldest.length >= 2 ? Number(oldest[1]) : now
      const retryAfterMs = oldestTimestamp + windowMs - now
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(Math.max(retryAfterMs, 1000) / 1000),
      }
    }

    // Add current request
    await redis.zadd(key, now, `${now}:${Math.random()}`)
    // Set expiry on the key itself
    await redis.expire(key, 120)

    return { allowed: true }
  } catch (error) {
    console.error("[RATE_LIMITER] Redis unavailable, falling back to in-memory:", error)
    return checkMemoryRateLimit(key, limitRpm, windowMs)
  }
}
