// 日志相关功能 - 使用 Axiom
import { generateUUID } from "./utils"
import { isAxiomConfigured, ingestEvents, queryAxiom, getDataset } from "../axiom"

export interface Log {
  id: string
  user_id: string
  game_id: string | null
  action: string
  details: any
  ip_address: string | null
  user_agent: string | null
  created_at: string
  billing_mode: string | null
  billed_to: string | null
}

/**
 * Redact base64 content from log data
 */
function redactBase64(obj: any): any {
  if (obj === null || obj === undefined) return obj

  if (typeof obj === "string") {
    const dataUriRedacted = obj.replace(
      /data:([a-zA-Z0-9]+\/[a-zA-Z0-9\-+.]+)?;base64,[A-Za-z0-9+/=]{50,}/g,
      "[BASE64_DATA_URI_REDACTED]"
    )
    return dataUriRedacted.replace(
      /(?<![A-Za-z0-9+/])[A-Za-z0-9+/]{100,}={0,2}(?![A-Za-z0-9+/])/g,
      "[BASE64_REDACTED]"
    )
  }

  if (Array.isArray(obj)) return obj.map(redactBase64)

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
  requestId?: string
}): Promise<Log> {
  const { userId, action, details, gameId, ipAddress, userAgent, billedTo, billingMode, sdkType, sdkVersion, requestId } = data

  const logId = requestId || generateUUID()
  const timestamp = new Date()

  const event = redactBase64({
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
    _time: timestamp.toISOString(),
  })

  // 1. Console log (guaranteed)
  console.log(`[LOG] action=${action} userId=${userId} gameId=${gameId || "null"} sdk=${sdkType || "None"}/${sdkVersion || "None"}`)

  // 2. Push to Axiom
  try {
    if (isAxiomConfigured()) {
      await ingestEvents([event])
    }
  } catch (err) {
    console.error("[Axiom] Ingest failed:", err)
  }

  return {
    id: logId,
    user_id: userId,
    game_id: gameId || null,
    action,
    details: details || null,
    ip_address: ipAddress || null,
    user_agent: userAgent || null,
    created_at: timestamp.toISOString(),
    billing_mode: billingMode || null,
    billed_to: billedTo || null,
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
  try {
    if (!isAxiomConfigured()) return []

    const apl = `['${getDataset()}']
      | where game_id == '${escapeApl(gameId)}' and billed_to == '${escapeApl(billedTo)}'
      | sort by _time desc
      | limit ${limit}`

    const result = await queryAxiom(apl)
    return parseAxiomResults(result)
  } catch (error) {
    console.error("[Axiom] Query failed:", error)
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

  try {
    if (!isAxiomConfigured()) return []

    const conditions: string[] = []
    if (action) conditions.push(`action == '${escapeApl(action)}'`)
    if (gameId) conditions.push(`game_id == '${escapeApl(gameId)}'`)
    if (userId) conditions.push(`user_id == '${escapeApl(userId)}'`)

    const where = conditions.length > 0 ? `| where ${conditions.join(" and ")}` : ""
    const fetchLimit = limit + offset

    const apl = `['${getDataset()}']
      ${where}
      | sort by _time desc
      | limit ${fetchLimit}`

    const result = await queryAxiom(apl)
    const allLogs = parseAxiomResults(result)
    return allLogs.slice(offset, offset + limit)
  } catch (error) {
    console.error("[Axiom] Query failed:", error)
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

  try {
    if (!isAxiomConfigured()) return 0

    const conditions: string[] = []
    if (action) conditions.push(`action == '${escapeApl(action)}'`)
    if (gameId) conditions.push(`game_id == '${escapeApl(gameId)}'`)
    if (userId) conditions.push(`user_id == '${escapeApl(userId)}'`)

    const where = conditions.length > 0 ? `| where ${conditions.join(" and ")}` : ""

    const apl = `['${getDataset()}']
      ${where}
      | summarize count()`

    const result = await queryAxiom(apl)

    // Axiom returns count in the first match
    if (result.matches && result.matches.length > 0) {
      const count = result.matches[0].data?.["count_"] ?? result.matches[0]["count_"]
      return typeof count === "number" ? count : parseInt(String(count), 10) || 0
    }
    return 0
  } catch (error) {
    console.error("[Axiom] Count query failed:", error)
    return 0
  }
}

/**
 * Escape string for APL queries
 */
function escapeApl(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")
}

/**
 * Parse Axiom query results into Log objects
 */
function parseAxiomResults(result: { matches?: any[] }): Log[] {
  if (!result.matches) return []

  return result.matches.map((match) => {
    const d = match.data ?? match
    return {
      id: d.id || generateUUID(),
      user_id: d.user_id || "",
      game_id: d.game_id || null,
      action: d.action || "",
      details: d.details || null,
      ip_address: d.ip_address || null,
      user_agent: d.user_agent || null,
      created_at: d._time || match._time || new Date().toISOString(),
      billing_mode: d.billing_mode || null,
      billed_to: d.billed_to || null,
    }
  })
}
