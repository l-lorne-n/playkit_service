import { getRedis } from "./redis"

// Exchange-rate cache. Single source of truth for the `exchange_rates:usd` key
// shared across api / dashboard / player payment paths. Written by the
// api cron (`/api/cron/sync-exchange-rates`); read at currency-conversion time.
//
// TTL is a 2h self-healing backstop: if the sync cron stops, cached rates
// expire instead of being served stale forever. (Previously api/admin wrote
// this key with NO TTL, defeating the backstop — consolidated here so every
// writer uses the same policy.)
export const EXCHANGE_RATE_KEY = "exchange_rates:usd"
export const EXCHANGE_RATE_TIMESTAMP_KEY = "exchange_rates:usd:timestamp"

const EXCHANGE_RATE_TTL_S = 7200 // 2 hours

export interface ExchangeRateData {
  result: string
  base_code: string
  time_last_update_utc: string
  time_next_update_utc: string
  conversion_rates: Record<string, number>
}

/**
 * Save exchange rates to Redis (2h TTL self-healing backstop).
 */
export async function saveExchangeRates(data: ExchangeRateData): Promise<void> {
  const redis = getRedis()
  await redis.set(EXCHANGE_RATE_KEY, JSON.stringify(data), "EX", EXCHANGE_RATE_TTL_S)
  await redis.set(
    EXCHANGE_RATE_TIMESTAMP_KEY,
    new Date().toISOString(),
    "EX",
    EXCHANGE_RATE_TTL_S,
  )
}

/**
 * Get the full exchange-rate payload from Redis, or null if absent.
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
 * Get a specific USD→target conversion rate, or null if unavailable.
 */
export async function getExchangeRate(targetCurrency: string): Promise<number | null> {
  const data = await getExchangeRates()
  if (!data || !data.conversion_rates) {
    return null
  }
  return data.conversion_rates[targetCurrency.toUpperCase()] ?? null
}

/**
 * Get the last-update timestamp of the cached rates.
 */
export async function getExchangeRateTimestamp(): Promise<string | null> {
  const redis = getRedis()
  return await redis.get(EXCHANGE_RATE_TIMESTAMP_KEY)
}
