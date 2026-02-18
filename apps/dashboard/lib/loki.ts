// Grafana Cloud Loki client for logging
// Uses direct HTTP API for push and query operations

const LOKI_URL = process.env.GRAFANA_LOKI_URL
const LOKI_USER = process.env.GRAFANA_LOKI_USER
const LOKI_TOKEN = process.env.GRAFANA_LOKI_TOKEN

// Check if Loki is configured
export function isLokiConfigured(): boolean {
  return Boolean(LOKI_URL && LOKI_USER && LOKI_TOKEN)
}

// Loki push API types
export interface LokiStream {
  stream: Record<string, string> // Labels (indexed)
  values: [string, string, Record<string, string>?][] // [timestamp_ns, log_line, structured_metadata?]
}

export interface LokiPushRequest {
  streams: LokiStream[]
}

// Loki query API types
export interface LokiQueryParams {
  query: string // LogQL query
  limit?: number
  start?: string // RFC3339 or Unix timestamp
  end?: string
  direction?: "forward" | "backward"
}

export interface LokiQueryResult {
  status: string
  data: {
    resultType: "streams" | "matrix" | "vector"
    result: LokiStreamResult[]
  }
}

export interface LokiStreamResult {
  stream: Record<string, string>
  values: [string, string][] // [timestamp_ns, log_line]
}

// Metric query result for count_over_time
export interface LokiMetricResult {
  status: string
  data: {
    resultType: "vector" | "matrix"
    result: {
      metric: Record<string, string>
      value?: [number, string] // [timestamp, value] for vector
      values?: [number, string][] // for matrix
    }[]
  }
}

/**
 * Get Loki auth headers
 */
function getLokiHeaders(): HeadersInit {
  if (!LOKI_USER || !LOKI_TOKEN) {
    throw new Error("Loki credentials not configured")
  }
  const auth = Buffer.from(`${LOKI_USER}:${LOKI_TOKEN}`).toString("base64")
  return {
    "Content-Type": "application/json",
    Authorization: `Basic ${auth}`,
  }
}

/**
 * Push logs to Loki
 */
export async function pushToLoki(request: LokiPushRequest): Promise<void> {
  if (!LOKI_URL) {
    throw new Error("GRAFANA_LOKI_URL is not configured")
  }

  try {
    const response = await fetch(`${LOKI_URL}/loki/api/v1/push`, {
      method: "POST",
      headers: getLokiHeaders(),
      body: JSON.stringify(request),
    })

    if (!response.ok) {
      const text = await response.text()
      console.error(`[Loki] Push failed: ${response.status} - ${text}`)
      throw new Error(`Loki push failed: ${response.status}`)
    }
  } catch (error) {
    console.error("[Loki] Push error:", error)
    throw error
  }
}

/**
 * Query logs from Loki using LogQL
 */
export async function queryLoki(params: LokiQueryParams): Promise<LokiQueryResult> {
  if (!LOKI_URL) {
    throw new Error("GRAFANA_LOKI_URL is not configured")
  }

  const searchParams = new URLSearchParams()
  searchParams.set("query", params.query)
  if (params.limit) searchParams.set("limit", String(params.limit))
  if (params.start) searchParams.set("start", params.start)
  if (params.end) searchParams.set("end", params.end)
  if (params.direction) searchParams.set("direction", params.direction)

  try {
    const response = await fetch(
      `${LOKI_URL}/loki/api/v1/query_range?${searchParams.toString()}`,
      {
        method: "GET",
        headers: getLokiHeaders(),
      }
    )

    if (!response.ok) {
      const text = await response.text()
      console.error(`[Loki] Query failed: ${response.status} - ${text}`)
      throw new Error(`Loki query failed: ${response.status}`)
    }

    return await response.json()
  } catch (error) {
    console.error("[Loki] Query error:", error)
    throw error
  }
}

/**
 * Query Loki for instant metrics (like count_over_time)
 */
export async function queryLokiMetric(query: string): Promise<LokiMetricResult> {
  if (!LOKI_URL) {
    throw new Error("GRAFANA_LOKI_URL is not configured")
  }

  const searchParams = new URLSearchParams()
  searchParams.set("query", query)

  try {
    const response = await fetch(
      `${LOKI_URL}/loki/api/v1/query?${searchParams.toString()}`,
      {
        method: "GET",
        headers: getLokiHeaders(),
      }
    )

    if (!response.ok) {
      const text = await response.text()
      console.error(`[Loki] Metric query failed: ${response.status} - ${text}`)
      throw new Error(`Loki metric query failed: ${response.status}`)
    }

    return await response.json()
  } catch (error) {
    console.error("[Loki] Metric query error:", error)
    throw error
  }
}

/**
 * Helper to escape LogQL label values
 */
export function escapeLabelValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')
}

/**
 * Helper to build label selector string
 */
export function buildLabelSelector(labels: Record<string, string | undefined>): string {
  const parts: string[] = []
  for (const [key, value] of Object.entries(labels)) {
    if (value !== undefined && value !== null) {
      parts.push(`${key}="${escapeLabelValue(value)}"`)
    }
  }
  return parts.join(", ")
}
