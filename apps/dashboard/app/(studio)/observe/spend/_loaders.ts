import "server-only"

import { db, USD_TO_CNY_DISPLAY_RATE } from "@playkit/db"
import { sql } from "@playkit/db/orm"
import { resolveChannelScope } from "../../monetize/_lib/resolve-channel"
import type {
  SpendBundle,
  SpendByModelRow,
  SpendByProviderRow,
  SpendDailyPoint,
  SpendRange,
  SpendView,
} from "./_types"

export const SPEND_RANGES: readonly SpendRange[] = [
  "24h",
  "7d",
  "30d",
  "90d",
] as const

export function parseSpendRange(
  raw: string | null | undefined,
): SpendRange {
  if (!raw) return "30d"
  return (SPEND_RANGES as readonly string[]).includes(raw)
    ? (raw as SpendRange)
    : "30d"
}

function rangeToInterval(range: SpendRange): {
  intervalDays: number
  groupByDays: number
} {
  switch (range) {
    case "24h":
      return { intervalDays: 1, groupByDays: 1 }
    case "7d":
      return { intervalDays: 7, groupByDays: 1 }
    case "30d":
      return { intervalDays: 30, groupByDays: 1 }
    case "90d":
      return { intervalDays: 90, groupByDays: 1 }
  }
}

async function aggregate(channelId: string, range: SpendRange): Promise<SpendBundle> {
  const { intervalDays } = rangeToInterval(range)

  // Totals
  type TotalsRow = {
    requests: string | number
    tokens: string | number
    cost_usd: string | number
  }
  const totalsRes = await db.execute<TotalsRow>(sql`
    SELECT
      COUNT(*)::bigint AS requests,
      COALESCE(SUM(total_tokens), 0)::bigint AS tokens,
      COALESCE(SUM(total_cost_usd::numeric), 0)::float AS cost_usd
    FROM model_usage
    WHERE game_id = ${channelId}
      AND created_at >= NOW() - (${intervalDays} * INTERVAL '1 day')
  `)
  const t = totalsRes.rows[0] ?? { requests: 0, tokens: 0, cost_usd: 0 }

  // By model
  type ModelRow = {
    model_name: string
    provider: string
    requests: string | number
    tokens: string | number
    cost_usd: string | number
  }
  const byModelRes = await db.execute<ModelRow>(sql`
    SELECT
      model_name,
      provider,
      COUNT(*)::bigint AS requests,
      COALESCE(SUM(total_tokens), 0)::bigint AS tokens,
      COALESCE(SUM(total_cost_usd::numeric), 0)::float AS cost_usd
    FROM model_usage
    WHERE game_id = ${channelId}
      AND created_at >= NOW() - (${intervalDays} * INTERVAL '1 day')
    GROUP BY model_name, provider
    ORDER BY cost_usd DESC
  `)
  const byModel: SpendByModelRow[] = byModelRes.rows.map((r) => ({
    modelName: r.model_name,
    provider: r.provider,
    requests: Number(r.requests ?? 0),
    tokens: Number(r.tokens ?? 0),
    costUsd: Number(r.cost_usd ?? 0),
  }))

  // By provider (for pie chart)
  type ProviderRow = {
    provider: string
    requests: string | number
    cost_usd: string | number
  }
  const byProviderRes = await db.execute<ProviderRow>(sql`
    SELECT
      provider,
      COUNT(*)::bigint AS requests,
      COALESCE(SUM(total_cost_usd::numeric), 0)::float AS cost_usd
    FROM model_usage
    WHERE game_id = ${channelId}
      AND created_at >= NOW() - (${intervalDays} * INTERVAL '1 day')
    GROUP BY provider
    ORDER BY cost_usd DESC
  `)
  const byProvider: SpendByProviderRow[] = byProviderRes.rows.map((r) => ({
    provider: r.provider,
    requests: Number(r.requests ?? 0),
    costUsd: Number(r.cost_usd ?? 0),
  }))

  // Daily trend
  type DailyRow = {
    date: string
    cost_usd: string | number
    requests: string | number
  }
  const dailyRes = await db.execute<DailyRow>(sql`
    WITH day_series AS (
      SELECT generate_series(
        DATE_TRUNC('day', NOW() - (${intervalDays} * INTERVAL '1 day')),
        DATE_TRUNC('day', NOW()),
        '1 day'
      ) AS d
    )
    SELECT
      to_char(ds.d, 'YYYY-MM-DD') AS date,
      COALESCE(SUM(mu.total_cost_usd::numeric), 0)::float AS cost_usd,
      COUNT(mu.*)::bigint AS requests
    FROM day_series ds
    LEFT JOIN model_usage mu ON (
      mu.game_id = ${channelId}
      AND mu.created_at >= ds.d
      AND mu.created_at < ds.d + INTERVAL '1 day'
    )
    GROUP BY ds.d
    ORDER BY ds.d ASC
  `)
  const daily: SpendDailyPoint[] = dailyRes.rows.map((r) => ({
    date: r.date,
    costUsd: Number(r.cost_usd ?? 0),
    requests: Number(r.requests ?? 0),
  }))

  const totalCostUsd = Number(t.cost_usd ?? 0)

  return {
    channelId,
    channelName: "",
    range,
    totals: {
      totalCostUsd,
      totalCostCny: totalCostUsd * USD_TO_CNY_DISPLAY_RATE,
      totalRequests: Number(t.requests ?? 0),
      totalTokens: Number(t.tokens ?? 0),
    },
    byModel,
    byProvider,
    daily,
  }
}

export async function loadSpendView(
  searchChannelId: string | null,
  range: SpendRange,
): Promise<SpendView> {
  const scope = await resolveChannelScope(searchChannelId)
  if (!scope.current) return { kind: "no-channel", channels: [] }

  const bundle = await aggregate(scope.current.id, range)
  bundle.channelName = scope.current.name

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

/** CSV serialiser for `byModel` aggregated rows. */
export function spendByModelToCsv(rows: SpendByModelRow[]): string {
  const header = ["model_name", "provider", "requests", "tokens", "cost_usd"]
  const lines = [header.join(",")]
  for (const r of rows) {
    lines.push(
      [
        csvField(r.modelName),
        csvField(r.provider),
        String(r.requests),
        String(r.tokens),
        r.costUsd.toFixed(6),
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

/** Export entry point for the Server Action. */
export async function loadSpendForExport(
  channelId: string,
  range: SpendRange,
): Promise<SpendByModelRow[]> {
  const bundle = await aggregate(channelId, range)
  return bundle.byModel
}
