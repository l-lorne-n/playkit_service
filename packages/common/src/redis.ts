import Redis from "ioredis"

// Shared ioredis client (Upstash). Single source of truth for every app/package
// in the monorepo — do NOT copy this into app-local lib/redis files. All clients
// connect to the same instance via REDIS_URL; key namespaces keep concerns apart
// (routing:table:*, exchange_rates:*, circuit-breaker:*, rate-limit:* …).
const getRedisClient = () => {
  const redisUrl = process.env.REDIS_URL

  if (!redisUrl) {
    throw new Error("REDIS_URL is not configured")
  }

  return new Redis(redisUrl, {
    maxRetriesPerRequest: 3,
    enableAutoPipelining: true,
    retryStrategy: (times) => {
      if (times > 3) {
        return null
      }
      return Math.min(times * 100, 3000)
    },
  })
}

// Singleton Redis instance (per process).
let redisInstance: Redis | null = null

export function getRedis(): Redis {
  if (!redisInstance) {
    redisInstance = getRedisClient()
  }
  return redisInstance
}
