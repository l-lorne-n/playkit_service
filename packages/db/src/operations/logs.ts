// 日志相关功能 - 使用自有 ClickHouse 实例
import { generateUUID } from "./utils"
import {
  isClickhouseConfigured,
  insertEvents,
  queryRows,
  getLogsTable,
} from "../clickhouse"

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

/** ClickHouse row shape for the logs table (all text columns + naive UTC time). */
interface LogRow {
  id: string
  action: string
  user_id: string
  game_id: string
  details: string
  ip_address: string
  user_agent: string
  billed_to: string
  billing_mode: string
  sdk_type: string
  sdk_version: string
  _time: string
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

/** ClickHouse DateTime64(3, 'UTC') 接受 'YYYY-MM-DD HH:MM:SS.sss' 的朴素 UTC 串。 */
function toClickhouseTime(date: Date): string {
  return date.toISOString().replace("T", " ").replace("Z", "")
}

/** 把 ClickHouse 返回的 '_time' 还原成可被 new Date() 解析的 ISO 串。 */
function fromClickhouseTime(value: string | undefined): string {
  if (!value) return new Date().toISOString()
  // 'YYYY-MM-DD HH:MM:SS.sss' -> ISO（UTC）
  return `${value.replace(" ", "T")}Z`
}

function rowToLog(row: LogRow): Log {
  let details: any = null
  if (row.details) {
    try {
      details = JSON.parse(row.details)
    } catch {
      details = row.details
    }
  }
  return {
    id: row.id || generateUUID(),
    user_id: row.user_id || "",
    game_id: row.game_id || null,
    action: row.action || "",
    details,
    ip_address: row.ip_address || null,
    user_agent: row.user_agent || null,
    created_at: fromClickhouseTime(row._time),
    billing_mode: row.billing_mode || null,
    billed_to: row.billed_to || null,
  }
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

  // ClickHouse 列均为非空 String，缺失值统一写空串；details 序列化为 JSON 文本。
  const event = redactBase64({
    id: logId,
    action,
    user_id: userId,
    game_id: gameId || "",
    details: details != null ? JSON.stringify(details) : "",
    ip_address: ipAddress || "",
    user_agent: userAgent?.substring(0, 200) || "",
    billed_to: billedTo || userId,
    billing_mode: billingMode || "",
    sdk_type: sdkType || "None",
    sdk_version: sdkVersion || "None",
    _time: toClickhouseTime(timestamp),
  })

  // 1. Console log (guaranteed)
  console.log(`[LOG] action=${action} userId=${userId} gameId=${gameId || "null"} sdk=${sdkType || "None"}/${sdkVersion || "None"}`)

  // 2. Push to ClickHouse (失败不阻塞业务)
  try {
    if (isClickhouseConfigured()) {
      await insertEvents([event])
    }
  } catch (err) {
    console.error("[ClickHouse] Ingest failed:", err)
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

const LOG_COLUMNS =
  "id, action, user_id, game_id, details, ip_address, user_agent, billed_to, billing_mode, sdk_type, sdk_version, _time"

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
    if (!isClickhouseConfigured()) return []

    const rows = await queryRows<LogRow>(
      `SELECT ${LOG_COLUMNS} FROM ${getLogsTable()}
       WHERE game_id = {game_id:String} AND billed_to = {billed_to:String}
       ORDER BY _time DESC
       LIMIT {limit:UInt32}`,
      { game_id: gameId, billed_to: billedTo, limit },
    )
    return rows.map(rowToLog)
  } catch (error) {
    console.error("[ClickHouse] Query failed:", error)
    return []
  }
}

/**
 * Build a parameterized WHERE clause from the optional admin filters.
 */
function buildFilters(filters: {
  gameId?: string
  userId?: string
  action?: string
  since?: Date
}): { where: string; params: Record<string, unknown> } {
  const conditions: string[] = []
  const params: Record<string, unknown> = {}
  if (filters.action) {
    conditions.push("action = {action:String}")
    params.action = filters.action
  }
  if (filters.gameId) {
    conditions.push("game_id = {game_id:String}")
    params.game_id = filters.gameId
  }
  if (filters.userId) {
    conditions.push("user_id = {user_id:String}")
    params.user_id = filters.userId
  }
  if (filters.since) {
    conditions.push("_time >= {since:DateTime64(3)}")
    params.since = toClickhouseTime(filters.since)
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : ""
  return { where, params }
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
    if (!isClickhouseConfigured()) return []

    const { where, params } = buildFilters({ gameId, userId, action })

    const rows = await queryRows<LogRow>(
      `SELECT ${LOG_COLUMNS} FROM ${getLogsTable()}
       ${where}
       ORDER BY _time DESC
       LIMIT {limit:UInt32} OFFSET {offset:UInt32}`,
      { ...params, limit, offset },
    )
    return rows.map(rowToLog)
  } catch (error) {
    console.error("[ClickHouse] Query failed:", error)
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
  /** 仅统计该时刻（含）之后的日志，用于「近 N 天」类指标。 */
  since?: Date
}): Promise<number> {
  const { gameId, userId, action, since } = filters

  try {
    if (!isClickhouseConfigured()) return 0

    const { where, params } = buildFilters({ gameId, userId, action, since })

    const rows = await queryRows<{ c: string }>(
      `SELECT count() AS c FROM ${getLogsTable()} ${where}`,
      params,
    )
    const raw = rows[0]?.c
    const count = typeof raw === "number" ? raw : parseInt(String(raw ?? "0"), 10)
    return Number.isFinite(count) ? count : 0
  } catch (error) {
    console.error("[ClickHouse] Count query failed:", error)
    return 0
  }
}
