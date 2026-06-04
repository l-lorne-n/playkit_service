// ClickHouse client for structured log ingestion and querying.
// 自有 ClickHouse 实例替代 Axiom：同为列式/时序存储，HTTP 接口对 serverless 友好。
import { createClient, type ClickHouseClient } from "@clickhouse/client"

const CLICKHOUSE_URL = process.env.CLICKHOUSE_URL
const CLICKHOUSE_USER = process.env.CLICKHOUSE_USER
const CLICKHOUSE_PASSWORD = process.env.CLICKHOUSE_PASSWORD
const CLICKHOUSE_DATABASE = process.env.CLICKHOUSE_DATABASE
const CLICKHOUSE_LOGS_TABLE = process.env.CLICKHOUSE_LOGS_TABLE || "game_logs"
// 实例处于 Cloudflare Access 之后，需在每个请求附带 service-token 头。
const CF_ACCESS_CLIENT_ID = process.env.CLICKHOUSE_CF_ACCESS_CLIENT_ID
const CF_ACCESS_CLIENT_SECRET = process.env.CLICKHOUSE_CF_ACCESS_CLIENT_SECRET

let _client: ClickHouseClient | null = null

function getClient(): ClickHouseClient {
  if (!_client) {
    if (!CLICKHOUSE_URL) {
      throw new Error("CLICKHOUSE_URL is not configured")
    }
    const httpHeaders: Record<string, string> = {}
    if (CF_ACCESS_CLIENT_ID && CF_ACCESS_CLIENT_SECRET) {
      httpHeaders["CF-Access-Client-Id"] = CF_ACCESS_CLIENT_ID
      httpHeaders["CF-Access-Client-Secret"] = CF_ACCESS_CLIENT_SECRET
    }
    _client = createClient({
      url: CLICKHOUSE_URL,
      username: CLICKHOUSE_USER,
      password: CLICKHOUSE_PASSWORD,
      database: CLICKHOUSE_DATABASE,
      // Cloudflare Access service-token 头随每个请求发送。
      http_headers:
        Object.keys(httpHeaders).length > 0 ? httpHeaders : undefined,
      // 高频小批量写入：交给服务端异步攒批，serverless 端无需缓存、也不会产生海量小 part。
      clickhouse_settings: {
        async_insert: 1,
        wait_for_async_insert: 0,
      },
    })
  }
  return _client
}

export function isClickhouseConfigured(): boolean {
  return Boolean(CLICKHOUSE_URL && CLICKHOUSE_DATABASE)
}

export function getLogsTable(): string {
  return CLICKHOUSE_LOGS_TABLE
}

/**
 * Ingest events into the ClickHouse logs table (async insert, fire-and-forget).
 */
export async function insertEvents(
  events: Record<string, unknown>[],
): Promise<void> {
  if (events.length === 0) return
  const client = getClient()
  await client.insert({
    table: CLICKHOUSE_LOGS_TABLE,
    values: events,
    format: "JSONEachRow",
  })
}

/**
 * Run a parameterized SELECT and return decoded rows.
 * Use `{name:Type}` placeholders in `sql` with values in `params` (injection-safe).
 */
export async function queryRows<T = Record<string, unknown>>(
  sql: string,
  params?: Record<string, unknown>,
): Promise<T[]> {
  const client = getClient()
  const resultSet = await client.query({
    query: sql,
    format: "JSONEachRow",
    query_params: params,
  })
  return resultSet.json<T>()
}

/** 仅暴露非敏感的 URL（协议+主机），隐去任何凭据。 */
function maskUrlHost(url?: string): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    return `${u.protocol}//${u.host}`
  } catch {
    return url.slice(0, 40)
  }
}

export type ClickhouseDiagnostics = {
  config: {
    configured: boolean
    urlHost: string | null
    database: string | null
    table: string
    hasUser: boolean
    hasPassword: boolean
    cfAccess: boolean
  }
  ping: { ok: boolean; latencyMs: number | null; error: string | null }
  table: {
    exists: boolean
    rowCount: number | null
    latestTime: string | null
    error: string | null
  }
}

/**
 * 连接自检：返回（脱敏的）配置、连通性（SELECT 1）、日志表是否存在与行数/最新时间。
 * 不抛错——任何失败都收敛进结果里，供 admin 调试页展示。
 */
export async function runClickhouseDiagnostics(): Promise<ClickhouseDiagnostics> {
  const config = {
    configured: isClickhouseConfigured(),
    urlHost: maskUrlHost(CLICKHOUSE_URL),
    database: CLICKHOUSE_DATABASE ?? null,
    table: CLICKHOUSE_LOGS_TABLE,
    hasUser: Boolean(CLICKHOUSE_USER),
    hasPassword: Boolean(CLICKHOUSE_PASSWORD),
    cfAccess: Boolean(CF_ACCESS_CLIENT_ID && CF_ACCESS_CLIENT_SECRET),
  }
  const ping: ClickhouseDiagnostics["ping"] = {
    ok: false,
    latencyMs: null,
    error: null,
  }
  const table: ClickhouseDiagnostics["table"] = {
    exists: false,
    rowCount: null,
    latestTime: null,
    error: null,
  }

  if (!config.configured) {
    ping.error = "CLICKHOUSE_URL / CLICKHOUSE_DATABASE 未配置"
    table.error = "未配置，跳过"
    return { config, ping, table }
  }

  const started = Date.now()
  try {
    await queryRows("SELECT 1 AS ok")
    ping.ok = true
    ping.latencyMs = Date.now() - started
  } catch (err) {
    ping.latencyMs = Date.now() - started
    ping.error = err instanceof Error ? err.message : String(err)
    table.error = "连接失败，跳过"
    return { config, ping, table }
  }

  try {
    const existsRows = await queryRows<{ c: string }>(
      "SELECT count() AS c FROM system.tables WHERE database = {db:String} AND name = {tbl:String}",
      { db: CLICKHOUSE_DATABASE, tbl: CLICKHOUSE_LOGS_TABLE },
    )
    table.exists = Number(existsRows[0]?.c ?? 0) > 0
    if (!table.exists) {
      table.error = `表 ${CLICKHOUSE_DATABASE}.${CLICKHOUSE_LOGS_TABLE} 不存在`
    } else {
      const stat = await queryRows<{ c: string; latest: string | null }>(
        `SELECT count() AS c, max(_time) AS latest FROM ${CLICKHOUSE_LOGS_TABLE}`,
      )
      const rowCount = Number(stat[0]?.c ?? 0)
      table.rowCount = rowCount
      table.latestTime = rowCount > 0 ? (stat[0]?.latest ?? null) : null
    }
  } catch (err) {
    table.error = err instanceof Error ? err.message : String(err)
  }

  return { config, ping, table }
}
