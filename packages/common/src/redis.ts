import Redis from "ioredis"

// Upstash Redis client - 使用 ioredis 连接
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

// Singleton Redis instance
let redisInstance: Redis | null = null

export function getRedis(): Redis {
  if (!redisInstance) {
    redisInstance = getRedisClient()
  }
  return redisInstance
}

// Exchange rate related keys and types
export const EXCHANGE_RATE_KEY = "exchange_rates:usd"
export const EXCHANGE_RATE_TIMESTAMP_KEY = "exchange_rates:usd:timestamp"

export interface ExchangeRateData {
  result: string
  base_code: string
  time_last_update_utc: string
  time_next_update_utc: string
  conversion_rates: Record<string, number>
}

/**
 * Save exchange rates to Redis
 */
export async function saveExchangeRates(data: ExchangeRateData): Promise<void> {
  const redis = getRedis()

  // Store the full exchange rate data (2h TTL as self-healing backstop)
  await redis.set(EXCHANGE_RATE_KEY, JSON.stringify(data), "EX", 7200)

  // Store the timestamp separately for quick access
  await redis.set(EXCHANGE_RATE_TIMESTAMP_KEY, new Date().toISOString(), "EX", 7200)
}

/**
 * Get exchange rates from Redis
 */
export async function getExchangeRates(): Promise<ExchangeRateData | null> {
  const redis = getRedis()
  const data = await redis.get(EXCHANGE_RATE_KEY)

  if (!data) {
    return null
  }

  return JSON.parse(data) as ExchangeRateData
}

/**
 * Get specific exchange rate (USD to target currency)
 */
export async function getExchangeRate(targetCurrency: string): Promise<number | null> {
  const data = await getExchangeRates()

  if (!data || !data.conversion_rates) {
    return null
  }

  return data.conversion_rates[targetCurrency.toUpperCase()] ?? null
}

/**
 * Get exchange rate last update timestamp
 */
export async function getExchangeRateTimestamp(): Promise<string | null> {
  const redis = getRedis()
  return await redis.get(EXCHANGE_RATE_TIMESTAMP_KEY)
}
