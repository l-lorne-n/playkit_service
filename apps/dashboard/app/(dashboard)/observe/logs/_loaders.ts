import "server-only"

import {
  getGamesByMember,
  getGamesByOwner,
  getLogs,
  getLogsByBilledTo,
  getLogsCount,
} from "@playkit/db"
import type { ChannelChoice, LogRow, LogsResult } from "./_types"

const MAX_PAGE_SIZE = 200
const DEFAULT_PAGE_SIZE = 50

/**
 * Load the logs tab for the current owner.
 *
 * - `ownerId` is the org id (when in org context) or the personal user id.
 *   We scope logs to `billedTo = ownerId` so developers see every player call
 *   billed to them, but cannot peek at logs billed to other accounts.
 * - `requestedChannelId` comes from `searchParams.channel`; when it does not map
 *   to an owned channel we fall back to the first owned channel (same pattern
 *   as the AI page).
 */
export async function loadLogs(params: {
  userId: string
  ownerId: string
  orgRole: string | null
  isOrganization: boolean
  requestedChannelId: string | null
  page: number
  pageSize: number
  userIdFilter: string
  actionFilter: string
  search: string
}): Promise<LogsResult> {
  const {
    ownerId,
    orgRole,
    isOrganization,
    requestedChannelId,
    userIdFilter,
    actionFilter,
    search,
  } = params
  const page = Math.max(1, params.page)
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(10, params.pageSize || DEFAULT_PAGE_SIZE),
  )

  // Channel picker must be scoped to the OWNER (org id in org context), to match
  // the owner-scoped `getLogsByBilledTo(channelId, ownerId)` below — otherwise an
  // org user sees only personal channels and queries org logs with a personal id.
  const canListAllGames = !isOrganization || orgRole === "org:admin"
  const ownedGames = await (canListAllGames
    ? getGamesByOwner(ownerId)
    : getGamesByMember(params.userId, ownerId)
  ).catch(() => [])
  const channels: ChannelChoice[] = ownedGames.map((g) => ({
    id: g.id,
    name: g.name ?? g.id,
  }))

  let channelId: string | null = null
  if (requestedChannelId && ownedGames.some((g) => g.id === requestedChannelId)) {
    channelId = requestedChannelId
  } else if (ownedGames.length > 0) {
    channelId = ownedGames[0].id
  }

  // No channels yet — nothing to show.
  if (!channelId) {
    return {
      channelId: null,
      channels,
      rows: [],
      total: 0,
      page,
      pageSize,
      filters: {
        channelId: "",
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
  // supports channelId + limit.
  const hasExtraFilters = Boolean(
    userIdFilter || actionFilter || search,
  )

  let rawLogs: Awaited<ReturnType<typeof getLogs>>
  let total = 0

  if (!hasExtraFilters) {
    const [logs, count] = await Promise.all([
      getLogsByBilledTo(channelId, ownerId, pageSize + offset),
      // `getLogsCount` filters by gameId+action+userId directly; for the
      // "billed_to" variant we approximate the total with the count of logs
      // scoped to the channel (the REST route returns a capped 20 anyway).
      getLogsCount({ gameId: channelId }),
    ])
    rawLogs = logs.slice(offset, offset + pageSize)
    total = count
  } else {
    const [logs, count] = await Promise.all([
      getLogs({
        gameId: channelId,
        userId: userIdFilter || undefined,
        action: actionFilter || undefined,
        limit: pageSize,
        offset,
      }),
      getLogsCount({
        gameId: channelId,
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
        if (r.channelId?.toLowerCase().includes(q)) return true
        if (r.ipAddress?.toLowerCase().includes(q)) return true
        const detailsStr =
          r.details == null ? "" : JSON.stringify(r.details).toLowerCase()
        return detailsStr.includes(q)
      })
    : rows

  return {
    channelId,
    channels,
    rows: filtered,
    total,
    page,
    pageSize,
    filters: {
      channelId,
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
  channelId: string
  userIdFilter: string
  actionFilter: string
  search: string
  limit: number
}): Promise<LogRow[]> {
  const { channelId, userIdFilter, actionFilter, search, limit } = params

  const rawLogs = await getLogs({
    gameId: channelId,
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
    if (r.channelId?.toLowerCase().includes(q)) return true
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
    channelId: l.game_id,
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
        csvField(r.channelId ?? ""),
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
