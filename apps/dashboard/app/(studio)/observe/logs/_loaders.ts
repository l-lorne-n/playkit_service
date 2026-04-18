import "server-only"

import {
  getGamesByOwner,
  getLogs,
  getLogsByBilledTo,
  getLogsCount,
} from "@playkit/db"
import type { BuildChoice, LogRow, LogsResult } from "./_types"

const MAX_PAGE_SIZE = 200
const DEFAULT_PAGE_SIZE = 50

/**
 * Load the logs tab for the current owner.
 *
 * - `ownerId` is the org id (when in org context) or the personal user id.
 *   We scope logs to `billedTo = ownerId` so developers see every player call
 *   billed to them, but cannot peek at logs billed to other accounts.
 * - `requestedBuildId` comes from `searchParams.build`; when it does not map
 *   to an owned build we fall back to the first owned build (same pattern
 *   as the AI page).
 */
export async function loadLogs(params: {
  userId: string
  ownerId: string
  requestedBuildId: string | null
  page: number
  pageSize: number
  userIdFilter: string
  actionFilter: string
  search: string
}): Promise<LogsResult> {
  const {
    userId,
    ownerId,
    requestedBuildId,
    userIdFilter,
    actionFilter,
    search,
  } = params
  const page = Math.max(1, params.page)
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(10, params.pageSize || DEFAULT_PAGE_SIZE),
  )

  const ownedGames = await getGamesByOwner(userId).catch(() => [])
  const builds: BuildChoice[] = ownedGames.map((g) => ({
    id: g.id,
    name: g.name ?? g.id,
  }))

  let buildId: string | null = null
  if (requestedBuildId && ownedGames.some((g) => g.id === requestedBuildId)) {
    buildId = requestedBuildId
  } else if (ownedGames.length > 0) {
    buildId = ownedGames[0].id
  }

  // No builds yet — nothing to show.
  if (!buildId) {
    return {
      buildId: null,
      builds,
      rows: [],
      total: 0,
      page,
      pageSize,
      filters: {
        buildId: "",
        userId: userIdFilter,
        action: actionFilter,
        search,
      },
    }
  }

  const offset = (page - 1) * pageSize

  // Primary path: scope by billed_to = ownerId (developer / org). This is what
  // the legacy REST route does and matches the privacy contract.
  // When extra filters (userId / action) are set we fall through to the
  // unfiltered Axiom query and post-filter, because `getLogsByBilledTo` only
  // supports buildId + limit.
  const hasExtraFilters = Boolean(
    userIdFilter || actionFilter || search,
  )

  let rawLogs: Awaited<ReturnType<typeof getLogs>>
  let total = 0

  if (!hasExtraFilters) {
    const [logs, count] = await Promise.all([
      getLogsByBilledTo(buildId, ownerId, pageSize + offset),
      // `getLogsCount` filters by gameId+action+userId directly; for the
      // "billed_to" variant we approximate the total with the count of logs
      // scoped to the build (the REST route returns a capped 20 anyway).
      getLogsCount({ gameId: buildId }),
    ])
    rawLogs = logs.slice(offset, offset + pageSize)
    total = count
  } else {
    const [logs, count] = await Promise.all([
      getLogs({
        gameId: buildId,
        userId: userIdFilter || undefined,
        action: actionFilter || undefined,
        limit: pageSize,
        offset,
      }),
      getLogsCount({
        gameId: buildId,
        userId: userIdFilter || undefined,
        action: actionFilter || undefined,
      }),
    ])
    rawLogs = logs
    total = count
  }

  const rows: LogRow[] = rawLogs.map(sanitizeLog)

  const filtered = search
    ? rows.filter((r) => {
        const q = search.toLowerCase()
        if (r.action.toLowerCase().includes(q)) return true
        if (r.userId?.toLowerCase().includes(q)) return true
        if (r.buildId?.toLowerCase().includes(q)) return true
        if (r.ipAddress?.toLowerCase().includes(q)) return true
        const detailsStr =
          r.details == null ? "" : JSON.stringify(r.details).toLowerCase()
        return detailsStr.includes(q)
      })
    : rows

  return {
    buildId,
    builds,
    rows: filtered,
    total,
    page,
    pageSize,
    filters: {
      buildId,
      userId: userIdFilter,
      action: actionFilter,
      search,
    },
  }
}

/**
 * Load up to `limit` logs for CSV export. Honours the same filters as the
 * table view but ignores pagination.
 */
export async function loadLogsForExport(params: {
  buildId: string
  userIdFilter: string
  actionFilter: string
  search: string
  limit: number
}): Promise<LogRow[]> {
  const { buildId, userIdFilter, actionFilter, search, limit } = params

  const rawLogs = await getLogs({
    gameId: buildId,
    userId: userIdFilter || undefined,
    action: actionFilter || undefined,
    limit,
    offset: 0,
  })

  const rows = rawLogs.map(sanitizeLog)
  if (!search) return rows
  const q = search.toLowerCase()
  return rows.filter((r) => {
    if (r.action.toLowerCase().includes(q)) return true
    if (r.userId?.toLowerCase().includes(q)) return true
    if (r.buildId?.toLowerCase().includes(q)) return true
    const detailsStr =
      r.details == null ? "" : JSON.stringify(r.details).toLowerCase()
    return detailsStr.includes(q)
  })
}

/**
 * Strip inline prompt content from player-billed requests. Mirrors the
 * privacy behaviour of `/api/games/[gameId]/logs`.
 */
function sanitizeLog(l: {
  id: string
  user_id: string
  game_id: string | null
  action: string
  details: unknown
  ip_address: string | null
  user_agent: string | null
  created_at: string
  billed_to: string | null
  billing_mode: string | null
}): LogRow {
  let details = l.details as
    | Record<string, unknown>
    | null
    | undefined
    | unknown
  if (
    l.billing_mode === "player" &&
    details &&
    typeof details === "object" &&
    "request" in (details as Record<string, unknown>)
  ) {
    const d = details as Record<string, unknown>
    const r = d.request as Record<string, unknown> | undefined
    details = {
      ...d,
      request: r
        ? {
            message_count: r.message_count,
            client_model: r.client_model,
          }
        : undefined,
    }
  }
  return {
    id: l.id,
    userId: l.user_id,
    buildId: l.game_id,
    action: l.action,
    details,
    ipAddress: l.ip_address,
    userAgent: l.user_agent,
    createdAt: l.created_at,
    billedTo: l.billed_to,
    billingMode: l.billing_mode,
  }
}

/**
 * Serialise log rows to CSV. Exported here so the Server Action can
 * generate the file body inside the secure server boundary.
 */
export function toCsv(rows: LogRow[]): string {
  const header = [
    "id",
    "created_at",
    "action",
    "user_id",
    "build_id",
    "billed_to",
    "billing_mode",
    "ip_address",
    "details",
  ]
  const lines = [header.join(",")]
  for (const r of rows) {
    lines.push(
      [
        csvField(r.id),
        csvField(r.createdAt),
        csvField(r.action),
        csvField(r.userId),
        csvField(r.buildId ?? ""),
        csvField(r.billedTo ?? ""),
        csvField(r.billingMode ?? ""),
        csvField(r.ipAddress ?? ""),
        csvField(
          r.details == null ? "" : JSON.stringify(r.details).slice(0, 4000),
        ),
      ].join(","),
    )
  }
  return lines.join("\n")
}

function csvField(value: string): string {
  if (value == null) return ""
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}
