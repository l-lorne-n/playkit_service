/**
 * AI Error Classifier
 *
 * Classifies AI errors into categories for:
 * 1. Failover decision (isRetryable)
 * 2. User-facing error messages
 * 3. Internal logging and monitoring
 */

import { ERROR_CODES } from "@playkit/common/errors"
import { isSimulatedError, type SimulatedError } from "@/lib/ai/simulation"

export interface ClassifiedError {
  code: string
  message: string
  statusCode: number
  isRetryable: boolean // Can be retried with another provider
  isProviderError: boolean // Is this a provider-side error
  isSimulated?: boolean // Is this a simulated error for testing
  originalError?: Error
}

/**
 * Classify an AI error for failover and error handling
 */
export function classifyAIError(error: unknown): ClassifiedError {
  if (!(error instanceof Error)) {
    return {
      code: ERROR_CODES.INTERNAL_ERROR,
      message: "Unknown error",
      statusCode: 500,
      isRetryable: false,
      isProviderError: false,
    }
  }

  // 0. Simulated errors (for testing) - always retryable. Route to the right code so the
  // downstream key-failure classifier treats auth / rate_limit simulations as key-attributable.
  if (isSimulatedError(error)) {
    if (error.simulatedType === "auth") {
      return {
        code: ERROR_CODES.PROVIDER_AUTH_ERROR,
        message: error.message,
        statusCode: 502,
        isRetryable: true,
        isProviderError: true,
        isSimulated: true,
        originalError: error,
      }
    }
    if (error.simulatedType === "rate_limit") {
      return {
        code: ERROR_CODES.PROVIDER_RATE_LIMIT,
        message: error.message,
        statusCode: 429,
        isRetryable: true,
        isProviderError: true,
        isSimulated: true,
        originalError: error,
      }
    }
    return {
      code: "SIMULATED_PROVIDER_ERROR",
      message: error.message,
      statusCode: 502,
      isRetryable: true,
      isProviderError: true,
      isSimulated: true,
      originalError: error,
    }
  }

  // 1. Timeout errors - retryable with other provider
  if (isTimeoutError(error)) {
    return {
      code: ERROR_CODES.TIMEOUT_REACHED,
      message: "Request timed out",
      statusCode: 504,
      isRetryable: true,
      isProviderError: true,
      originalError: error,
    }
  }

  // 2. Rate limit errors - retryable with other provider
  if (isRateLimitError(error)) {
    return {
      code: ERROR_CODES.PROVIDER_RATE_LIMIT,
      message: "Provider rate limit exceeded",
      statusCode: 429,
      isRetryable: true,
      isProviderError: true,
      originalError: error,
    }
  }

  // 3. Authentication errors - retryable (API key might be invalid for this provider)
  if (isAuthError(error)) {
    return {
      code: ERROR_CODES.PROVIDER_AUTH_ERROR,
      message: "Provider authentication failed",
      statusCode: 502,
      isRetryable: true,
      isProviderError: true,
      originalError: error,
    }
  }

  // 4. Quota errors - retryable with other provider
  if (isQuotaError(error)) {
    return {
      code: ERROR_CODES.PROVIDER_PAYMENT_REQUIRED,
      message: "Provider quota exceeded",
      statusCode: 402,
      isRetryable: true,
      isProviderError: true,
      originalError: error,
    }
  }

  // 5. Model not found at provider - retryable
  if (isModelError(error)) {
    return {
      code: "PROVIDER_MODEL_ERROR",
      message: "Model not available at provider",
      statusCode: 503,
      isRetryable: true,
      isProviderError: true,
      originalError: error,
    }
  }

  // 6. Network/Connection errors - retryable
  if (isNetworkError(error)) {
    return {
      code: ERROR_CODES.NETWORK_ERROR,
      message: "Network connection error",
      statusCode: 502,
      isRetryable: true,
      isProviderError: true,
      originalError: error,
    }
  }

  // 7. Content moderation errors - NOT retryable (same content will be flagged)
  if (isModerationError(error)) {
    return {
      code: ERROR_CODES.MODERATION_FLAGGED,
      message: "Content flagged by moderation",
      statusCode: 400,
      isRetryable: false,
      isProviderError: false,
      originalError: error,
    }
  }

  // 8. Invalid request errors - NOT retryable (client error)
  if (isInvalidRequestError(error)) {
    return {
      code: ERROR_CODES.INVALID_REQUEST,
      message: "Invalid request parameters",
      statusCode: 400,
      isRetryable: false,
      isProviderError: false,
      originalError: error,
    }
  }

  // 9. Other Provider errors (generic) - retryable
  if (isProviderError(error)) {
    return {
      code: ERROR_CODES.PROVIDER_ERROR,
      message: "Provider request failed",
      statusCode: 502,
      isRetryable: true,
      isProviderError: true,
      originalError: error,
    }
  }

  // 10. Internal errors - NOT retryable
  return {
    code: ERROR_CODES.INTERNAL_ERROR,
    message: error.message || "Internal server error",
    statusCode: 500,
    isRetryable: false,
    isProviderError: false,
    originalError: error,
  }
}

// ============================================================================
// Error Detection Helpers
// ============================================================================

function isTimeoutError(error: Error): boolean {
  const message = error.message.toLowerCase()
  return (
    error.name === "TimeoutError" ||
    error.name === "AbortError" ||
    message.includes("timeout") ||
    message.includes("aborted due to timeout") ||
    message.includes("operation was aborted") ||
    message.includes("timed out") ||
    message.includes("deadline exceeded")
  )
}

function isRateLimitError(error: Error): boolean {
  const message = error.message.toLowerCase()
  return (
    message.includes("rate limit") ||
    message.includes("rate_limit") ||
    message.includes("429") ||
    message.includes("too many requests") ||
    message.includes("throttl")
  )
}

function isAuthError(error: Error): boolean {
  const message = error.message.toLowerCase()
  return (
    message.includes("api key") ||
    message.includes("api_key") ||
    message.includes("authentication") ||
    message.includes("unauthorized") ||
    message.includes("401") ||
    message.includes("invalid key") ||
    message.includes("invalid_api_key") ||
    message.includes("incorrect api key")
  )
}

function isQuotaError(error: Error): boolean {
  const message = error.message.toLowerCase()
  return (
    message.includes("quota") ||
    message.includes("insufficient") ||
    message.includes("billing") ||
    message.includes("payment required") ||
    message.includes("402") ||
    message.includes("exceeded your current quota") ||
    message.includes("credit")
  )
}

function isModelError(error: Error): boolean {
  const message = error.message.toLowerCase()
  return (
    message.includes("model not found") ||
    message.includes("model_not_found") ||
    message.includes("does not exist") ||
    message.includes("invalid model") ||
    message.includes("unsupported model") ||
    message.includes("no such model")
  )
}

function isNetworkError(error: Error): boolean {
  const message = error.message.toLowerCase()
  return (
    message.includes("network") ||
    message.includes("fetch failed") ||
    message.includes("econnrefused") ||
    message.includes("econnreset") ||
    message.includes("enotfound") ||
    message.includes("connection refused") ||
    message.includes("connection reset") ||
    message.includes("socket hang up") ||
    message.includes("dns") ||
    error.name === "FetchError" ||
    error.name === "NetworkError"
  )
}

function isModerationError(error: Error): boolean {
  const message = error.message.toLowerCase()
  return (
    message.includes("content policy") ||
    message.includes("content_policy") ||
    message.includes("moderation") ||
    message.includes("flagged") ||
    message.includes("safety") ||
    message.includes("harmful") ||
    message.includes("inappropriate")
  )
}

function isInvalidRequestError(error: Error): boolean {
  const message = error.message.toLowerCase()
  return (
    message.includes("invalid request") ||
    message.includes("invalid_request") ||
    message.includes("bad request") ||
    message.includes("400") ||
    message.includes("validation error") ||
    message.includes("invalid parameter") ||
    message.includes("missing required")
  )
}

function isProviderError(error: Error): boolean {
  const message = error.message.toLowerCase()
  return (
    error.name === "AISDKError" ||
    error.cause !== undefined ||
    message.includes("provider") ||
    message.includes("api") ||
    message.includes("request failed") ||
    message.includes("500") ||
    message.includes("502") ||
    message.includes("503") ||
    message.includes("504") ||
    message.includes("internal server error") ||
    message.includes("service unavailable") ||
    /50[0-9]/.test(message)
  )
}

// ============================================================================
// Custom Error Types
// ============================================================================

export interface FailedAttempt {
  templateId: string
  provider: string
  modelName: string
  error: string
  errorCode: string
  timestamp: number
  latencyMs: number
}

/**
 * Error thrown when all providers fail
 */
export class AllProvidersFailedError extends Error {
  public readonly attempts: FailedAttempt[]
  public readonly modelName: string

  constructor(modelName: string, attempts: FailedAttempt[]) {
    super(`All providers failed for model: ${modelName}`)
    this.name = "AllProvidersFailedError"
    this.modelName = modelName
    this.attempts = attempts
  }
}

/**
 * Error thrown when no providers are available
 */
export class NoProvidersAvailableError extends Error {
  public readonly modelName: string

  constructor(modelName: string) {
    super(`No providers available for model: ${modelName}`)
    this.name = "NoProvidersAvailableError"
    this.modelName = modelName
  }
}
