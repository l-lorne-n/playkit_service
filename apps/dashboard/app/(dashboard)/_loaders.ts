import "server-only"

import { db } from "@playkit/db"
import { sql } from "@playkit/db/orm"
import { resolveChannelScope } from "./monetize/_lib/resolve-channel"
import { loadAvailableGifts } from "./wallet/_loaders"
import type { OverviewView } from "./_types"

export async function loadOverview(
  searchChannelId: string | null,
): Promise<OverviewView> {
  const scope = await resolveChannelScope(searchChannelId)
  if (!scope.current) return { kind: "no-channel" }

  const channelId = scope.current.id

  const [totals, requestsTrend, spendTrend, topModels, recentLogs, availableGifts] =
    await Promise.all([
      loadTotals(channelId),
      loadRequestTrend(channelId),
      loadSpendTrend(channelId),
      loadTopModels(channelId),
      loadRecentLogs(channelId),
      loadAvailableGifts(),
    ])

  return {
    kind: "loaded",
    bundle: {
      channelId,
      channelName: scope.current.name,
      channelType: scope.current.channelType,
      billingTo: scope.current.billingTo,
      createdAt: scope.current.createdAt,
      availableGifts,
      ...totals,
      requestsTrend,
      spendTrend,
      topModels,
      recentLogs,
      channels: scope.channels.map((c) => ({
        id: c.id,
        name: c.name,
        channelType: c.channelType,
      })),
    },
  }
}

async function loadTotals(channelId: string) {
  type Row = {
    requests_24h: string | number
    errors_24h: string | number
    active_users_24h: string | number
    mau: string | number
    cost_usd_30d: string | number
  }
  const res = await db.execute<Row>(sql`
    WITH r AS (
      SELECT
        COUNT(*)::bigint AS requests_24h,
        COUNT(DISTINCT user_id)::bigint AS active_users_24h
      FROM model_usage
      WHERE game_id = ${channelId}
        AND created_at >= NOW() - INTERVAL '24 hours'
    ), e AS (
      SELECT COUNT(*) FILTER (WHERE success = false)::bigint AS errors_24h
      FROM failover_events
      WHERE game_id = ${channelId}::uuid
        AND created_at >= NOW() - INTERVAL '24 hours'
    ), m AS (
      SELECT COUNT(DISTINCT user_id)::bigint AS mau
      FROM model_usage
      WHERE game_id = ${channelId}
        AND created_at >= NOW() - INTERVAL '30 days'
    ), c AS (
      SELECT COALESCE(SUM(total_cost_usd::numeric), 0)::float AS cost_usd_30d
      FROM model_usage
      WHERE game_id = ${channelId}
        AND created_at >= NOW() - INTERVAL '30 days'
    )
    SELECT r.requests_24h, r.active_users_24h, e.errors_24h, m.mau, c.cost_usd_30d
    FROM r, e, m, c
  `)
  const row = res.rows[0]
  return {
    requests24h: Number(row?.requests_24h ?? 0),
    errors24h: Number(row?.errors_24h ?? 0),
    activeUsers24h: Number(row?.active_users_24h ?? 0),
    mau: Number(row?.mau ?? 0),
    costUsd30d: Number(row?.cost_usd_30d ?? 0),
  }
}

async function loadRequestTrend(channelId: string) {
  type Row = { date: string; requests: string | number }
  const res = await db.execute<Row>(sql`
    WITH day_series AS (
      SELECT generate_series(
        DATE_TRUNC('day', NOW() - INTERVAL '6 days'),
        DATE_TRUNC('day', NOW()),
        '1 day'
      ) AS date
    )
    SELECT
      ds.date,
      COUNT(mu.*)::bigint AS requests
    FROM day_series ds
    LEFT JOIN model_usage mu ON (
      mu.game_id = ${channelId}
      AND mu.created_at >= ds.date
      AND mu.created_at < ds.date + INTERVAL '1 day'
    )
    GROUP BY ds.date
    ORDER BY ds.date ASC
  `)
  return res.rows.map((r) => ({
    date: r.date,
    requests: Number(r.requests ?? 0),
  }))
}

async function loadSpendTrend(channelId: string) {
  type Row = { date: string; cost_usd: string | number }
  const res = await db.execute<Row>(sql`
    WITH day_series AS (
      SELECT generate_series(
        DATE_TRUNC('day', NOW() - INTERVAL '6 days'),
        DATE_TRUNC('day', NOW()),
        '1 day'
      ) AS date
    )
    SELECT
      ds.date,
      COALESCE(SUM(mu.total_cost_usd::numeric), 0)::float AS cost_usd
    FROM day_series ds
    LEFT JOIN model_usage mu ON (
      mu.game_id = ${channelId}
      AND mu.created_at >= ds.date
      AND mu.created_at < ds.date + INTERVAL '1 day'
    )
    GROUP BY ds.date
    ORDER BY ds.date ASC
  `)
  return res.rows.map((r) => ({
    date: r.date,
    costUsd: Number(r.cost_usd ?? 0),
  }))
}

async function loadTopModels(channelId: string) {
  type Row = {
    model_name: string
    requests: string | number
    cost_usd: string | number
  }
  const res = await db.execute<Row>(sql`
    SELECT
      model_name,
      COUNT(*)::bigint AS requests,
      COALESCE(SUM(total_cost_usd::numeric), 0)::float AS cost_usd
    FROM model_usage
    WHERE game_id = ${channelId}
      AND created_at >= NOW() - INTERVAL '30 days'
    GROUP BY model_name
    ORDER BY requests DESC
    LIMIT 5
  `)
  return res.rows.map((r) => ({
    modelName: r.model_name,
    requests: Number(r.requests ?? 0),
    costUsd: Number(r.cost_usd ?? 0),
  }))
}

async function loadRecentLogs(channelId: string) {
  type Row = {
    id: string
    model_name: string
    created_at: string
    total_cost_usd: string | number
  }
  const res = await db.execute<Row>(sql`
    SELECT id, model_name, created_at, total_cost_usd
    FROM model_usage
    WHERE game_id = ${channelId}
    ORDER BY created_at DESC
    LIMIT 5
  `)
  return res.rows.map((r) => ({
    id: r.id,
    modelName: r.model_name,
    createdAt: r.created_at,
    costUsd: Number(r.total_cost_usd ?? 0),
  }))
}
