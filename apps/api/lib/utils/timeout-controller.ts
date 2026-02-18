/**
 * Timeout Controller
 *
 * 提供统一的超时控制，基于总请求超时计算剩余时间。
 * 不设置单次调用上限，只保证总请求在 Vercel 限制内完成。
 */

import {
  REQUEST_TOTAL_TIMEOUT_MS,
  getRemainingTimeout,
  isRequestTimedOut,
  getElapsedTime,
} from "@/lib/constants/timeout"

// ============================================================================
// Types
// ============================================================================

export interface TimeoutController {
  /** AbortSignal，传给 AI SDK */
  signal: AbortSignal
  /** 清理函数，请求完成后调用 */
  cleanup: () => void
  /** 检查是否已超时 */
  isTimedOut: () => boolean
  /** 获取剩余时间（毫秒） */
  remainingMs: () => number
}

// ============================================================================
// Main Functions
// ============================================================================

/**
 * 创建超时控制器
 *
 * 超时时间 = 总请求超时 - 已用时间
 *
 * @param startTime - 请求开始时间 (Date.now())
 * @param reason - 超时原因标识，用于日志
 * @returns TimeoutController
 *
 * @example
 * ```typescript
 * const startTime = Date.now()
 * const timeout = createTimeoutController(startTime, 'generateText')
 *
 * try {
 *   const result = await generateText({
 *     ...params,
 *     abortSignal: timeout.signal,
 *   })
 * } finally {
 *   timeout.cleanup()
 * }
 * ```
 */
export function createTimeoutController(
  startTime: number,
  reason?: string
): TimeoutController {
  const controller = new AbortController()
  const remaining = getRemainingTimeout(startTime)

  // 已经没有剩余时间，立即中止
  if (remaining <= 0) {
    const elapsed = getElapsedTime(startTime)
    controller.abort(
      new Error(
        `Request timeout: ${reason || "no time remaining"} (elapsed: ${elapsed}ms)`
      )
    )
    return {
      signal: controller.signal,
      cleanup: () => {},
      isTimedOut: () => true,
      remainingMs: () => 0,
    }
  }

  const timeoutId = setTimeout(() => {
    const elapsed = getElapsedTime(startTime)
    controller.abort(
      new Error(
        `Request timeout after ${REQUEST_TOTAL_TIMEOUT_MS}ms: ${reason || "timeout"} (elapsed: ${elapsed}ms)`
      )
    )
  }, remaining)

  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timeoutId),
    isTimedOut: () => isRequestTimedOut(startTime),
    remainingMs: () => getRemainingTimeout(startTime),
  }
}

/**
 * 检测错误是否为超时错误
 *
 * @param error - 错误对象
 * @returns true 表示是超时错误
 */
export function isTimeoutError(error: unknown): boolean {
  if (error instanceof Error) {
    return (
      error.name === "TimeoutError" ||
      error.name === "AbortError" ||
      error.message.includes("timeout") ||
      error.message.includes("aborted") ||
      error.message.includes("Timeout") ||
      error.message.includes("ETIMEDOUT")
    )
  }
  return false
}
