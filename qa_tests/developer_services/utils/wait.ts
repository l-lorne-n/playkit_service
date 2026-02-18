/**
 * Wait and retry utilities for async operations
 */

/**
 * Wait for specified milliseconds
 */
export function wait(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * Retry an async operation with exponential backoff
 */
export async function retry<T>(
  fn: () => Promise<T>,
  options: {
    maxRetries?: number
    initialDelay?: number
    maxDelay?: number
    backoffMultiplier?: number
    shouldRetry?: (error: unknown) => boolean
  } = {}
): Promise<T> {
  const {
    maxRetries = 3,
    initialDelay = 1000,
    maxDelay = 30000,
    backoffMultiplier = 2,
    shouldRetry = () => true
  } = options

  let lastError: unknown
  let delay = initialDelay

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error

      if (attempt === maxRetries || !shouldRetry(error)) {
        throw error
      }

      console.log(`[RETRY] Attempt ${attempt + 1} failed, retrying in ${delay}ms...`)
      await wait(delay)
      delay = Math.min(delay * backoffMultiplier, maxDelay)
    }
  }

  throw lastError
}

/**
 * Poll an async operation until a condition is met
 */
export async function poll<T>(
  fn: () => Promise<T>,
  options: {
    condition: (result: T) => boolean
    interval?: number
    timeout?: number
    onPoll?: (result: T, elapsed: number) => void
  }
): Promise<T> {
  const {
    condition,
    interval = 5000,
    timeout = 300000, // 5 minutes default
    onPoll
  } = options

  const startTime = Date.now()

  while (true) {
    const elapsed = Date.now() - startTime

    if (elapsed > timeout) {
      throw new Error(`Polling timed out after ${timeout}ms`)
    }

    const result = await fn()

    if (onPoll) {
      onPoll(result, elapsed)
    }

    if (condition(result)) {
      return result
    }

    await wait(interval)
  }
}

/**
 * Wait for a URL to become available
 */
export async function waitForUrl(
  url: string,
  options: {
    timeout?: number
    interval?: number
  } = {}
): Promise<boolean> {
  const { timeout = 30000, interval = 1000 } = options
  const startTime = Date.now()

  while (Date.now() - startTime < timeout) {
    try {
      const response = await fetch(url, { method: 'HEAD' })
      if (response.ok) {
        return true
      }
    } catch {
      // Server not ready yet
    }
    await wait(interval)
  }

  return false
}
