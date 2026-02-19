/**
 * Sentry utilities - framework-agnostic core.
 *
 * This module accepts a Sentry SDK instance (either @sentry/nextjs or @sentry/node)
 * and returns all the utility functions. The two entry points re-export from here:
 *   - @playkit/common/sentry       → uses @sentry/nextjs
 *   - @playkit/common/sentry-node  → uses @sentry/node
 */

type SeverityLevel = "fatal" | "error" | "warning" | "log" | "info" | "debug"

interface SentryLike {
  logger: any
  captureException: (error: any, context?: any) => void
  flush: (timeout: number) => Promise<boolean>
  startSpan: (options: any, callback: any) => any
  setUser: (user: any) => void
  addBreadcrumb: (breadcrumb: any) => void
}

export function createSentryUtils(Sentry: SentryLike) {
  const logger = Sentry.logger as typeof Sentry.logger

  async function captureError(
    error: Error | unknown,
    context?: {
      tags?: Record<string, string>
      extra?: Record<string, unknown>
      level?: SeverityLevel
    }
  ) {
    Sentry.captureException(error, {
      tags: context?.tags,
      extra: context?.extra,
      level: context?.level || "error",
    })
    await Sentry.flush(2000)
  }

  async function captureApiError(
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
    await Sentry.flush(2000)
  }

  async function captureAuthError(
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
    await Sentry.flush(2000)
  }

  async function capturePaymentError(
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
    await Sentry.flush(2000)
  }

  async function withApiSpan<T>(
    name: string,
    op: string,
    fn: () => Promise<T>
  ): Promise<T> {
    return Sentry.startSpan(
      { op, name },
      async () => {
        return await fn()
      }
    )
  }

  function withUiSpan<T>(
    name: string,
    fn: () => T,
    attributes?: Record<string, unknown>
  ): T {
    return Sentry.startSpan(
      { op: "ui.click", name },
      (span: any) => {
        if (attributes) {
          Object.entries(attributes).forEach(([key, value]) => {
            span.setAttribute(key, String(value))
          })
        }
        return fn()
      }
    )
  }

  async function withHttpSpan<T>(
    method: string,
    url: string,
    fn: () => Promise<T>
  ): Promise<T> {
    return Sentry.startSpan(
      { op: "http.client", name: `${method} ${url}` },
      async () => {
        return await fn()
      }
    )
  }

  function setUserContext(userId: string, extra?: Record<string, unknown>) {
    Sentry.setUser({ id: userId, ...extra })
  }

  function clearUserContext() {
    Sentry.setUser(null)
  }

  function addBreadcrumb(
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

  return {
    logger,
    captureError,
    captureApiError,
    captureAuthError,
    capturePaymentError,
    withApiSpan,
    withUiSpan,
    withHttpSpan,
    setUserContext,
    clearUserContext,
    addBreadcrumb,
  }
}
