import * as Sentry from "@sentry/nextjs"

// Re-export logger with explicit type annotation to avoid type inference issues
export const logger = Sentry.logger as typeof Sentry.logger

/**
 * Capture a generic error with optional context
 * Note: This function flushes events to ensure they are sent before serverless function terminates
 */
export async function captureError(
  error: Error | unknown,
  context?: {
    tags?: Record<string, string>
    extra?: Record<string, unknown>
    level?: Sentry.SeverityLevel
  }
) {
  Sentry.captureException(error, {
    tags: context?.tags,
    extra: context?.extra,
    level: context?.level || "error",
  })
  // Flush events before serverless function terminates
  await Sentry.flush(2000)
}

/**
 * Capture an API error with standardized context
 * Note: This function flushes events to ensure they are sent before serverless function terminates
 */
export async function captureApiError(
  error: Error | unknown,
  apiName: string,
  method: string,
  extra?: Record<string, unknown>,
  sdkInfo?: { sdkType: string; sdkVersion: string }
) {
  Sentry.captureException(error, {
    tags: {
      api: apiName,
      method,
      type: "api_error",
      ...(sdkInfo?.sdkType && sdkInfo.sdkType !== "None" && { sdk_type: sdkInfo.sdkType }),
    },
    extra: {
      ...extra,
      ...(sdkInfo || {}),
      timestamp: new Date().toISOString(),
    },
  })
  // Flush events before serverless function terminates
  await Sentry.flush(2000)
}

/**
 * Capture an authentication error
 * Note: This function flushes events to ensure they are sent before serverless function terminates
 */
export async function captureAuthError(
  error: Error | unknown,
  authType: string,
  userId?: string
) {
  Sentry.captureException(error, {
    tags: {
      auth_type: authType,
      type: "auth_error",
    },
    extra: {
      userId,
      timestamp: new Date().toISOString(),
    },
  })
  // Flush events before serverless function terminates
  await Sentry.flush(2000)
}

/**
 * Capture a payment/billing error
 * Note: This function flushes events to ensure they are sent before serverless function terminates
 */
export async function capturePaymentError(
  error: Error | unknown,
  operation: string,
  extra?: Record<string, unknown>
) {
  Sentry.captureException(error, {
    tags: {
      operation,
      type: "payment_error",
    },
    extra: {
      ...extra,
      timestamp: new Date().toISOString(),
    },
    level: "error",
  })
  // Flush events before serverless function terminates
  await Sentry.flush(2000)
}

/**
 * Wrap an async API operation with Sentry span tracking
 */
export async function withApiSpan<T>(
  name: string,
  op: string,
  fn: () => Promise<T>
): Promise<T> {
  return Sentry.startSpan(
    {
      op,
      name,
    },
    async () => {
      return await fn()
    }
  )
}

/**
 * Wrap a UI operation with Sentry span tracking
 */
export function withUiSpan<T>(
  name: string,
  fn: () => T,
  attributes?: Record<string, unknown>
): T {
  return Sentry.startSpan(
    {
      op: "ui.click",
      name,
    },
    (span) => {
      if (attributes) {
        Object.entries(attributes).forEach(([key, value]) => {
          span.setAttribute(key, String(value))
        })
      }
      return fn()
    }
  )
}

/**
 * Wrap an HTTP client call with Sentry span tracking
 */
export async function withHttpSpan<T>(
  method: string,
  url: string,
  fn: () => Promise<T>
): Promise<T> {
  return Sentry.startSpan(
    {
      op: "http.client",
      name: `${method} ${url}`,
    },
    async () => {
      return await fn()
    }
  )
}

/**
 * Set user context for Sentry
 */
export function setUserContext(userId: string, extra?: Record<string, unknown>) {
  Sentry.setUser({
    id: userId,
    ...extra,
  })
}

/**
 * Clear user context
 */
export function clearUserContext() {
  Sentry.setUser(null)
}

/**
 * Add a breadcrumb for debugging
 */
export function addBreadcrumb(
  message: string,
  category: string,
  data?: Record<string, unknown>
) {
  Sentry.addBreadcrumb({
    message,
    category,
    data,
    level: "info",
  })
}
