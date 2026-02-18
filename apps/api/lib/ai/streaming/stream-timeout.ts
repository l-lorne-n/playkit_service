/**
 * Stream Timeout Wrapper
 *
 * 在 fullStream AsyncIterable 进入 TransformStream 管道之前包裹一层超时控制。
 * 超时时注入 finish 事件，现有管道自动处理：
 * - TransformStream 将 finish 转为 finish_reason chunk
 * - JsonToSseTransformStream 追加 data: [DONE]
 * - Response 关闭 → HTTP 连接断开
 *
 * 三个信号组合保证所有 SDK（JS/Unity/Unreal）都能干净处理。
 */

import { getRemainingTimeout } from "@/lib/constants/timeout"

/**
 * 包裹 fullStream AsyncIterable，添加超时保护
 *
 * 使用 Promise.race 竞争 iterator.next() 和 setTimeout。
 * 超时时 yield finish 事件（finishReason: "length" 表示截断），
 * 然后 return，让管道自动追加 [DONE] 并关闭连接。
 *
 * @param fullStream - AI SDK 的 fullStream AsyncIterable
 * @param startTime - 请求开始时间 (Date.now())
 */
export async function* wrapStreamWithTimeout(
  fullStream: AsyncIterable<any>,
  startTime: number,
): AsyncGenerator<any, void, unknown> {
  const iterator = fullStream[Symbol.asyncIterator]()
  let isFinished = false

  try {
    while (true) {
      const remaining = getRemainingTimeout(startTime)

      // 已经没有剩余时间
      if (remaining <= 0) {
        console.warn(`[STREAM-TIMEOUT] No time remaining, injecting finish event`)
        yield { type: "finish", finishReason: "length", usage: null }
        return
      }

      // Race between next chunk and timeout, with proper cleanup
      let timeoutId: ReturnType<typeof setTimeout> | undefined

      const timeoutPromise = new Promise<{ timeout: true }>((resolve) => {
        timeoutId = setTimeout(() => resolve({ timeout: true }), remaining)
      })

      const nextPromise = iterator.next().then(
        (r) => ({ ...r, timeout: false as const }),
      )

      // Attach a no-op catch to prevent unhandled rejection if timeout wins
      // and the upstream iterator later rejects. The error is harmless since
      // we'll call iterator.return() in the finally block.
      nextPromise.catch(() => {})

      const result = await Promise.race([nextPromise, timeoutPromise])

      // Always clear the timer to prevent leaks
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId)
      }

      if ("timeout" in result && result.timeout) {
        // 超时 - 注入终止序列
        console.warn(`[STREAM-TIMEOUT] Timeout reached, injecting finish event`)
        yield { type: "finish", finishReason: "length", usage: null }
        return
      }

      if (result.done) {
        isFinished = true
        return
      }

      if (result.value?.type === "finish") {
        isFinished = true
      }

      yield result.value
    }
  } finally {
    // 清理上游迭代器
    if (!isFinished && iterator.return) {
      try {
        await iterator.return(undefined)
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}
