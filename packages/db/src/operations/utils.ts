// 数据库工具函数和常量

/**
 * Retry wrapper for idempotent DB operations that may fail due to transient
 * Neon connection errors (CONNECTION_CLOSED, ECONNRESET, etc.).
 * Retries up to `maxRetries` times with exponential backoff.
 */
export async function withDbRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 2,
  baseDelayMs = 100,
): Promise<T> {
  let lastError: unknown
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error
      if (attempt < maxRetries && isTransientDbError(error)) {
        const delay = baseDelayMs * Math.pow(2, attempt)
        await new Promise(resolve => setTimeout(resolve, delay))
        continue
      }
      throw error
    }
  }
  throw lastError
}

function isTransientDbError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  const transientPatterns = [
    'CONNECTION_CLOSED',
    'CONNECT_TIMEOUT',
    'connection terminated',
    'ECONNRESET',
    'ECONNREFUSED',
    'ETIMEDOUT',
    'fetch failed',
    'socket hang up',
    // pg.Pool connectionTimeoutMillis timeout
    'timeout exceeded when trying to connect',
    // pg idle client killed
    'Connection terminated unexpectedly',
    // Neon pooler limit
    'too many connections',
    'remaining connection slots are reserved',
  ]
  return transientPatterns.some(p => message.includes(p))
}

// 注册时默认获得的积分
export const DEFAULT_CREDITS = 5.0
// 每日刷新获得的积分
export const DAILY_REFRESH_CREDITS = 2.0

// Helper function to generate UUID using Web Crypto API
export function generateUUID(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  // Fallback for environments without crypto.randomUUID
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === "x" ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

// Helper function to generate gift code
export function generateGiftCode(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
  let result = "GIFT"
  for (let i = 0; i < 8; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return result
}

// Helper function to generate API key placeholder
export function generateApiKeyPlaceholder(): string {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
  let result = "pl-"
  for (let i = 0; i < 48; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return result
}
