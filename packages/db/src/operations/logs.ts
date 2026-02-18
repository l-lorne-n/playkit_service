// 日志相关功能 - 使用 Grafana Loki
import { Log } from "../types"
import { generateUUID } from "./utils"
import {
  isLokiConfigured,
  pushToLoki,
  queryLoki,
  queryLokiMetric,
  buildLabelSelector,
  escapeLabelValue,
} from "../loki"

/**
 * Redact base64 content from log data
 * Matches common base64 patterns (data URIs, long base64 strings)
 */
function redactBase64(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj
  }

  if (typeof obj === "string") {
    // Match data URI (data:image/png;base64,xxxx or data:audio/wav;base64,xxxx etc.)
    const dataUriRedacted = obj.replace(
      /data:([a-zA-Z0-9]+\/[a-zA-Z0-9\-+.]+)?;base64,[A-Za-z0-9+/=]{50,}/g,
      "[BASE64_DATA_URI_REDACTED]"
    )
    // Match standalone base64 strings (at least 100 chars, typical for images/audio)
    return dataUriRedacted.replace(
      /(?<![A-Za-z0-9+/])[A-Za-z0-9+/]{100,}={0,2}(?![A-Za-z0-9+/])/g,
      "[BASE64_REDACTED]"
    )
  }

  if (Array.isArray(obj)) {
    return obj.map(redactBase64)
  }

  if (typeof obj === "object") {
    const redacted: Record<string, any> = {}
    for (const key of Object.keys(obj)) {
      redacted[key] = redactBase64(obj[key])
    }
    return redacted
  }

  return obj
}

export async function createLog(data: {
  userId: string
  action: string
  details?: any
  gameId?: string
  ipAddress?: string
  userAgent?: string
  billedTo?: string
  billingMode?: "developer" | "player"
  sdkType?: string
  sdkVersion?: string
}): Promise<Log> {
  const { userId, action, details, gameId, ipAddress, userAgent, billedTo, billingMode, sdkType, sdkVersion } = data

  const logId = generateUUID()
  const timestamp = new Date()

  // Labels (indexed, LOW CARDINALITY only)
  const labels: Record<string, string> = {
    app: "developerworks",
    action,
    level: "info",
    billing_mode: billingMode || "none",
    sdk_type: sdkType || "None",
  }

  // Structured metadata (searchable, supports high cardinality)
  const metadata: Record<string, string> = {
    user_id: userId,
    game_id: gameId || "none",
    billed_to: billedTo || userId,
    sdk_version: sdkVersion || "None",
  }

  // Log line (full data as JSON)
  const line = JSON.stringify(redactBase64({
    id: logId,
    action,
    user_id: userId,
    game_id: gameId || null,
    details: details || null,
    ip_address: ipAddress || null,
    user_agent: userAgent?.substring(0, 200) || null,
    billed_to: billedTo || userId,
    billing_mode: billingMode || null,
    sdk_type: sdkType || "None",
    sdk_version: sdkVersion || "None",
  }))

  // 1. Console log first (guaranteed, never lost)
  console.log(`[LOG] action=${action} userId=${userId} gameId=${gameId || "null"} sdk=${sdkType || "None"}/${sdkVersion || "None"}`)

  // 2. Push to Loki (failure does not affect return value)
  try {
    if (isLokiConfigured()) {
      await pushToLoki({
        streams: [{
          stream: labels,
          values: [[`${timestamp.getTime() * 1_000_000}`, line, metadata]],
        }],
      })
    }
  } catch (err) {
    console.error("[Loki] Push failed:", err)
  }

  // Return Log object for compatibility
  return {
    id: logId,
    user_id: userId,
    game_id: gameId || null,
    action,
    details: details || null,
    ip_address: ipAddress || null,
    user_agent: userAgent || null,
    created_at: timestamp.toISOString(),
  }
}

/**
 * Query logs by billing recipient
 * Used for developer dashboard - max 20 logs
 */
export async function getLogsByBilledTo(
  gameId: string,
  billedTo: string,
  limit: number = 20
): Promise<Log[]> {
  console.log(`[Loki] getLogsByBilledTo: gameId=${gameId}, billedTo=${billedTo}, limit=${limit}`)

  try {
    if (!isLokiConfigured()) {
      console.warn("[Loki] Not configured, returning empty logs")
      return []
    }

    // LogQL: label filter on app, structured metadata filter on game_id and billed_to
    const query = `{app="developerworks"} | game_id="${escapeLabelValue(gameId)}" | billed_to="${escapeLabelValue(billedTo)}"`

    const result = await queryLoki({
      query,
      limit,
      direction: "backward",
    })

    return parseLokiStreamResults(result.data.result)
  } catch (error) {
    console.error("[Loki] Query failed:", error)
    return []
  }
}

/**
 * Query logs with filters
 * Used for admin log viewer with pagination
 */
export async function getLogs(filters: {
  gameId?: string
  userId?: string
  action?: string
  limit?: number
  offset?: number
}): Promise<Log[]> {
  const { gameId, userId, action, limit = 100, offset = 0 } = filters

  console.log(`[Loki] getLogs:`, filters)

  try {
    if (!isLokiConfigured()) {
      console.warn("[Loki] Not configured, returning empty logs")
      return []
    }

    // Build label selector (low cardinality fields)
    const labelParts: Record<string, string | undefined> = {
      app: "developerworks",
    }
    if (action) labelParts.action = action

    let query = `{${buildLabelSelector(labelParts)}}`

    // Add structured metadata filters (high cardinality fields)
    if (gameId) query += ` | game_id="${escapeLabelValue(gameId)}"`
    if (userId) query += ` | user_id="${escapeLabelValue(userId)}"`

    // Loki doesn't support offset natively, so we fetch limit+offset and slice
    const fetchLimit = limit + offset

    const result = await queryLoki({
      query,
      limit: fetchLimit,
      direction: "backward",
    })

    const allLogs = parseLokiStreamResults(result.data.result)
    return allLogs.slice(offset, offset + limit)
  } catch (error) {
    console.error("[Loki] Query failed:", error)
    return []
  }
}

/**
 * Count logs matching filters
 * Used for admin pagination
 */
export async function getLogsCount(filters: {
  gameId?: string
  userId?: string
  action?: string
}): Promise<number> {
  const { gameId, userId, action } = filters

  console.log(`[Loki] getLogsCount:`, filters)

  try {
    if (!isLokiConfigured()) {
      return 0
    }

    // Build label selector
    const labelParts: Record<string, string | undefined> = {
      app: "developerworks",
    }
    if (action) labelParts.action = action

    let innerQuery = `{${buildLabelSelector(labelParts)}}`
    if (gameId) innerQuery += ` | game_id="${escapeLabelValue(gameId)}"`
    if (userId) innerQuery += ` | user_id="${escapeLabelValue(userId)}"`

    // Use count_over_time with a large range (30 days)
    const query = `count_over_time(${innerQuery} [720h])`

    const result = await queryLokiMetric(query)

    // Sum all values from the result
    let total = 0
    for (const entry of result.data.result) {
      if (entry.value) {
        total += parseInt(entry.value[1], 10)
      }
    }
    return total
  } catch (error) {
    console.error("[Loki] Count query failed:", error)
    return 0
  }
}

/**
 * Parse Loki stream results into Log objects
 */
function parseLokiStreamResults(streams: { stream: Record<string, string>; values: [string, string][] }[]): Log[] {
  const logs: Log[] = []

  for (const stream of streams) {
    for (const [_timestamp, logLine] of stream.values) {
      try {
        const parsed = JSON.parse(logLine)
        logs.push({
          id: parsed.id || generateUUID(),
          user_id: parsed.user_id || "",
          game_id: parsed.game_id || null,
          action: parsed.action || "",
          details: parsed.details || null,
          ip_address: parsed.ip_address || null,
          user_agent: parsed.user_agent || null,
          created_at: parsed.created_at || new Date(parseInt(_timestamp) / 1_000_000).toISOString(),
        })
      } catch {
        console.warn("[Loki] Failed to parse log line:", logLine.substring(0, 200))
      }
    }
  }

  return logs
}
