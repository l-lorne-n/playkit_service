import { getRedis } from "@playkit/common/redis"

/**
 * Sliding window rate limiter using Redis.
 * Returns whether the request is allowed and retry-after info.
 * Fails open: if Redis is unavailable, the request is allowed through.
 */
export async function checkRateLimit(
  gameId: string,
  slug: string,
  callerId: string,
  limitRpm: number
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  try {
    const redis = getRedis()
    const key = `mb:rl:${gameId}:${slug}:${callerId}`
    const now = Date.now()
    const windowMs = 60_000 // 1 minute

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
    console.error("[RATE_LIMITER] Redis unavailable, allowing request through:", error)
    return { allowed: true }
  }
}
