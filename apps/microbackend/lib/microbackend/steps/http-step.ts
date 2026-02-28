/**
 * HTTP Request Step
 *
 * Allows workflows to call external HTTP APIs.
 * Includes SSRF protection: blocks private IPs and non-HTTP protocols.
 */

import * as Sentry from "@sentry/nextjs"

// ---- SSRF Protection ----

const BLOCKED_IP_RANGES = [
  /^127\./,             // loopback
  /^10\./,              // private class A
  /^172\.(1[6-9]|2\d|3[01])\./,  // private class B
  /^192\.168\./,        // private class C
  /^169\.254\./,        // link-local
  /^0\./,               // "this" network
  /^::1$/,              // IPv6 loopback
  /^fc00:/i,            // IPv6 unique local
  /^fe80:/i,            // IPv6 link-local
]

function isBlockedUrl(urlString: string): boolean {
  try {
    const url = new URL(urlString)
    // Only allow http/https
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return true
    // Block private IPs
    const hostname = url.hostname
    for (const re of BLOCKED_IP_RANGES) {
      if (re.test(hostname)) return true
    }
    // Block localhost aliases
    if (hostname === 'localhost' || hostname === '[::1]') return true
    return false
  } catch {
    return true // Invalid URL → block
  }
}

// ---- Types ----

interface HttpStepConfig {
  url: string
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  headers?: Record<string, string>
  body?: unknown
  timeoutMs?: number
}

// ---- Execution ----

export async function executeHttpRequest(config: HttpStepConfig): Promise<Record<string, unknown>> {
  const { url, method, headers, body, timeoutMs = 10_000 } = config

  if (!url) {
    throw new Error('HTTP Request: url is required')
  }

  if (isBlockedUrl(url)) {
    throw new Error('HTTP Request: URL is not allowed (private network or non-HTTP protocol)')
  }

  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), timeoutMs)

    const fetchOptions: RequestInit = {
      method: method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      signal: controller.signal,
    }

    if (body !== undefined && method !== 'GET') {
      fetchOptions.body = typeof body === 'string' ? body : JSON.stringify(body)
    }

    const response = await fetch(url, fetchOptions)
    clearTimeout(timeout)

    let responseBody: unknown
    const contentType = response.headers.get('content-type') ?? ''
    if (contentType.includes('application/json')) {
      responseBody = await response.json()
    } else {
      responseBody = await response.text()
    }

    const responseHeaders: Record<string, string> = {}
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value
    })

    return {
      statusCode: response.status,
      body: responseBody,
      headers: responseHeaders,
      ok: response.ok,
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return {
        statusCode: 0,
        body: null,
        headers: {},
        ok: false,
        error: `Request timed out after ${timeoutMs}ms`,
      }
    }
    Sentry.captureException(error, { tags: { module: 'http-step' } })
    return {
      statusCode: 0,
      body: null,
      headers: {},
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}
