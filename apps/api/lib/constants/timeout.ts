/**
 * AI Request Timeout Configuration
 *
 * 超时策略：
 * - 只设置总请求超时，不设置单次调用上限
 * - 每次调用的超时 = 总请求超时 - 已用时间
 * - Vercel 会在 300 秒后强制终止请求
 */

/**
 * Vercel 强制终止时间 (不可配置)
 */
export const VERCEL_HARD_TIMEOUT_MS = 300_000 // 5 minutes

/**
 * 总请求超时
 * 默认: 270 秒 (4分30秒)，预留 30 秒缓冲给 Vercel 的 5 分钟限制
 */
export const REQUEST_TOTAL_TIMEOUT_MS = parseInt(
  process.env.AI_REQUEST_TOTAL_TIMEOUT_MS || "270000",
  10
)

/**
 * 获取剩余超时时间（毫秒）
 *
 * @param startTime - 请求开始时间 (Date.now())
 * @returns 剩余时间（毫秒），最小为 0
 */
export function getRemainingTimeout(startTime: number): number {
  const elapsed = Date.now() - startTime
  return Math.max(0, REQUEST_TOTAL_TIMEOUT_MS - elapsed)
}

/**
 * 检查是否已超过总请求超时
 *
 * @param startTime - 请求开始时间 (Date.now())
 * @returns true 表示已超时
 */
export function isRequestTimedOut(startTime: number): boolean {
  return getRemainingTimeout(startTime) <= 0
}

/**
 * 获取已用时间（毫秒）
 *
 * @param startTime - 请求开始时间 (Date.now())
 * @returns 已用时间（毫秒）
 */
export function getElapsedTime(startTime: number): number {
  return Date.now() - startTime
}
