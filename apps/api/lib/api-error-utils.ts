/**
 * API Error Utilities
 *
 * Safe error message extraction from API responses.
 * Handles various server response formats without causing [object Object] issues.
 */

/**
 * Safely extract error message from various API response formats.
 * Handles nested structures like:
 * - { message: "..." }
 * - { error: "..." }
 * - { error: { message: "..." } }
 * - { error: { error: "..." } }
 * - { error_description: "..." }
 * - { error: { errordesc: "..." } } (Steam API format)
 *
 * @param data - The parsed JSON response (or any value)
 * @param fallback - Fallback message if extraction fails
 * @returns A string error message
 */
export function extractErrorMessage(data: unknown, fallback: string): string {
  if (!data || typeof data !== 'object') {
    return fallback
  }

  const obj = data as Record<string, unknown>

  // Direct string properties
  if (typeof obj.message === 'string' && obj.message) {
    return obj.message
  }
  if (typeof obj.error === 'string' && obj.error) {
    return obj.error
  }
  if (typeof obj.error_description === 'string' && obj.error_description) {
    return obj.error_description
  }

  // Nested error object
  if (obj.error && typeof obj.error === 'object') {
    const errorObj = obj.error as Record<string, unknown>
    if (typeof errorObj.message === 'string' && errorObj.message) {
      return errorObj.message
    }
    if (typeof errorObj.error === 'string' && errorObj.error) {
      return errorObj.error
    }
    // Steam API format
    if (typeof errorObj.errordesc === 'string' && errorObj.errordesc) {
      return errorObj.errordesc
    }
  }

  // Response wrapper format { response: { error: { errordesc: "..." } } }
  if (obj.response && typeof obj.response === 'object') {
    const response = obj.response as Record<string, unknown>
    if (response.error && typeof response.error === 'object') {
      const errorObj = response.error as Record<string, unknown>
      if (typeof errorObj.errordesc === 'string' && errorObj.errordesc) {
        return errorObj.errordesc
      }
      if (typeof errorObj.message === 'string' && errorObj.message) {
        return errorObj.message
      }
    }
  }

  return fallback
}

/**
 * Safely parse JSON response and extract error message.
 * Use this instead of manual response.json() + error extraction.
 *
 * @param response - Fetch Response object
 * @param fallback - Fallback message if extraction fails
 * @returns A string error message
 */
export async function getResponseErrorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const text = await response.text()
    if (!text) {
      return `${fallback}: ${response.status}`
    }
    const data = JSON.parse(text)
    return extractErrorMessage(data, `${fallback}: ${response.status}`)
  } catch {
    return `${fallback}: ${response.status}`
  }
}

/**
 * Extract error message from a caught error.
 * Safely handles Error instances and unknown types.
 *
 * @param error - The caught error (unknown type)
 * @param fallback - Fallback message if extraction fails
 * @returns A string error message
 */
export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    return error.message
  }
  if (typeof error === 'string') {
    return error
  }
  if (error && typeof error === 'object') {
    return extractErrorMessage(error, fallback)
  }
  return fallback
}
