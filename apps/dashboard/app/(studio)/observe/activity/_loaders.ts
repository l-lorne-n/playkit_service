import "server-only"

import { db } from "@playkit/db"
import { sql } from "@playkit/db/orm"
import { resolveChannelScope } from "../../monetize/_lib/resolve-channel"
import type {
  ActivityBundle,
  ActivityPoint,
  ActivityRange,
  ActivityView,
  TopEndpoint,
  TopModel,
  TopPlayer,
} from "./_types"

export const ACTIVITY_RANGES: readonly ActivityRange[] = [
  "1h",
  "24h",
  "7d",
  "30d",
] as const

/**
 * Normalise a URL-provided string into a valid range. Falls back to 24h.
 */
export function parseRange(raw: string | null | undefined): ActivityRange {
  if (!raw) return "24h"
  return (ACTIVITY_RANGES as readonly string[]).includes(raw)
    ? (raw as ActivityRange)
    : "24h"
}

/**
 * Convert a range string to (intervalMinutes, groupByMinutes) for SQL bucketing.
 * Mirrors the legacy `/api/games/[gameId]/activity` shape so graphs look the
 * same as before.
 */
function rangeToBuckets(range: ActivityRange): {
  intervalMinutes: number
  groupByMinutes: number
} {
  switch (range) {
    case "1h":
      return { intervalMinutes: 60, groupByMinutes: 2 }
    case "24h":
      return { intervalMinutes: 24 * 60, groupByMinutes: 10 }
    case "7d":
      return { intervalMinutes: 7 * 24 * 60, groupByMinutes: 60 }
    case "30d":
      return { intervalMinutes: 30 * 24 * 60, groupByMinutes: 240 }
  }
}

/**
 * Load the activity bundle for the current owner's channel.
 */
export async function loadActivityView(
  searchChannelId: string | null,
  range: ActivityRange,
): Promise<ActivityView> {
  const scope = await resolveChannelScope(searchChannelId)
  if (!scope.current) return { kind: "no-channel", channels: [] }

  const channelId = scope.current.id
  const { intervalMinutes, groupByMinutes } = rangeToBuckets(range)

  // --- Bucketed request/error series -----------------------------------------
  type BaseRow = {
    time_bucket: string
    requests: string | number
    errors: string | number
  }
  const baseActivity = await db.execute<BaseRow>(sql`
    WITH time_series AS (
      SELECT generate_series(
        NOW() - (${intervalMinutes} * INTERVAL '1 minute'),
        NOW(),
        ${groupByMinutes} * INTERVAL '1 minute'
      ) AS time_bucket
    ),
    usage_data AS (
      SELECT
        ts.time_bucket,
        COUNT(mu.*) AS requests
      FROM time_series ts
      LEFT JOIN model_usage mu ON (
        mu.game_id = ${channelId}
        AND mu.created_at >= ts.time_bucket
        AND mu.created_at < ts.time_bucket + (${groupByMinutes} * INTERVAL '1 minute')
        AND mu.created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
      )
      GROUP BY ts.time_bucket
    ),
    error_data AS (
      SELECT
        ts.time_bucket,
        COUNT(fe.*) FILTER (WHERE fe.success = false) AS errors
      FROM time_series ts
      LEFT JOIN failover_events fe ON (
        fe.game_id = ${channelId}::uuid
        AND fe.created_at >= ts.time_bucket
        AND fe.created_at < ts.time_bucket + (${groupByMinutes} * INTERVAL '1 minute')
        AND fe.created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
      )
      GROUP BY ts.time_bucket
    )
    SELECT
      ts.time_bucket,
      COALESCE(ud.requests, 0) AS requests,
      COALESCE(ed.errors, 0) AS errors
    FROM time_series ts
    LEFT JOIN usage_data ud ON ts.time_bucket = ud.time_bucket
    LEFT JOIN error_data ed ON ts.time_bucket = ed.time_bucket
    ORDER BY ts.time_bucket ASC
  `)

  const series: ActivityPoint[] = baseActivity.rows.map((r) => ({
    timestamp: r.time_bucket,
    requests: Number(r.requests ?? 0),
    errors: Number(r.errors ?? 0),
  }))

  // --- DAU series (daily distinct user_id bucketing over the range) ---------
  type DauRow = { bucket: string; users: string | number }
  const dauQuery = await db.execute<DauRow>(sql`
    WITH day_series AS (
      SELECT generate_series(
        DATE_TRUNC('day', NOW() - (${intervalMinutes} * INTERVAL '1 minute')),
        DATE_TRUNC('day', NOW()),
        '1 day'
      ) AS bucket
    )
    SELECT
      ds.bucket,
      COUNT(DISTINCT mu.user_id) AS users
    FROM day_series ds
    LEFT JOIN model_usage mu ON (
      mu.game_id = ${channelId}
      AND mu.created_at >= ds.bucket
      AND mu.created_at < ds.bucket + INTERVAL '1 day'
    )
    GROUP BY ds.bucket
    ORDER BY ds.bucket ASC
  `)
  const dauSeries = dauQuery.rows.map((r) => ({
    date: r.bucket,
    users: Number(r.users ?? 0),
  }))

  // --- Top models in the range ---------------------------------------------
  type ModelRow = {
    model_name: string
    requests: string | number
    cost_usd: string | number
  }
  const modelsRes = await db.execute<ModelRow>(sql`
    SELECT
      mu.model_name,
      COUNT(*)::bigint AS requests,
      COALESCE(SUM(mu.total_cost_usd::numeric), 0)::float AS cost_usd
    FROM model_usage mu
    WHERE mu.game_id = ${channelId}
      AND mu.created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
    GROUP BY mu.model_name
    ORDER BY requests DESC
    LIMIT 10
  `)
  const topModels: TopModel[] = modelsRes.rows.map((r) => ({
    modelName: r.model_name,
    requests: Number(r.requests ?? 0),
    costUsd: Number(r.cost_usd ?? 0),
  }))

  // --- Top players in the range --------------------------------------------
  type PlayerRow = {
    user_id: string
    requests: string | number
    cost_usd: string | number
  }
  const playersRes = await db.execute<PlayerRow>(sql`
    SELECT
      mu.user_id,
      COUNT(*)::bigint AS requests,
      COALESCE(SUM(mu.total_cost_usd::numeric), 0)::float AS cost_usd
    FROM model_usage mu
    WHERE mu.game_id = ${channelId}
      AND mu.created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
    GROUP BY mu.user_id
    ORDER BY requests DESC
    LIMIT 10
  `)
  const topPlayers: TopPlayer[] = playersRes.rows.map((r) => ({
    userId: r.user_id,
    requests: Number(r.requests ?? 0),
    costUsd: Number(r.cost_usd ?? 0),
  }))

  // --- Top endpoints via audit logs (action column) ------------------------
  type EndpointRow = { action: string; requests: string | number }
  const endpointsRes = await db.execute<EndpointRow>(sql`
    SELECT
      l.action,
      COUNT(*)::bigint AS requests
    FROM logs l
    WHERE l.game_id = ${channelId}
      AND l.created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
    GROUP BY l.action
    ORDER BY requests DESC
    LIMIT 10
  `)
  const topEndpoints: TopEndpoint[] = endpointsRes.rows.map((r) => ({
    action: r.action,
    requests: Number(r.requests ?? 0),
  }))

  // --- Totals --------------------------------------------------------------
  type TotalsRow = {
    active_users: string | number
    requests: string | number
    errors: string | number
    mau: string | number
  }
  const totalsRes = await db.execute<TotalsRow>(sql`
    WITH r AS (
      SELECT
        COUNT(DISTINCT user_id)::bigint AS active_users,
        COUNT(*)::bigint AS requests
      FROM model_usage
      WHERE game_id = ${channelId}
        AND created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
    ), e AS (
      SELECT COUNT(*) FILTER (WHERE success = false)::bigint AS errors
      FROM failover_events
      WHERE game_id = ${channelId}::uuid
        AND created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
    ), m AS (
      SELECT COUNT(DISTINCT user_id)::bigint AS mau
      FROM model_usage
      WHERE game_id = ${channelId}
        AND created_at >= NOW() - INTERVAL '30 days'
    )
    SELECT r.active_users, r.requests, e.errors, m.mau
    FROM r, e, m
  `)
  const t = totalsRes.rows[0] ?? {
    active_users: 0,
    requests: 0,
    errors: 0,
    mau: 0,
  }

  const bundle: ActivityBundle = {
    channelId,
    channelName: scope.current.name,
    range,
    series,
    dauSeries,
    topPlayers,
    topModels,
    topEndpoints,
    totals: {
      activeUsers: Number(t.active_users ?? 0),
      monthlyActiveUsers: Number(t.mau ?? 0),
      requests: Number(t.requests ?? 0),
      errors: Number(t.errors ?? 0),
    },
  }

  return {
    kind: "loaded",
    bundle,
    channels: scope.channels.map((b) => ({
      id: b.id,
      name: b.name,
      channelType: b.channelType,
    })),
  }
}
