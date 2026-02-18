import { eq, and, gte, desc } from "drizzle-orm"
import { mbDb } from "../drizzle"
import { microbackend_usage } from "../schema/schema"

export async function insertUsageRecord(data: {
  game_id: string
  owner_id: string
  usage_type: string
  quantity: string
  unit: string
  cost_usd: string
  period_start: string
  period_end: string
  metadata?: unknown
}) {
  await mbDb.insert(microbackend_usage).values({
    game_id: data.game_id,
    owner_id: data.owner_id,
    usage_type: data.usage_type,
    quantity: data.quantity,
    unit: data.unit,
    cost_usd: data.cost_usd,
    period_start: data.period_start,
    period_end: data.period_end,
    metadata: data.metadata ?? null,
  })
}

export async function getRecentUsage(gameId: string, days: number = 7, limit: number = 50) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()

  return mbDb
    .select()
    .from(microbackend_usage)
    .where(
      and(
        eq(microbackend_usage.game_id, gameId),
        gte(microbackend_usage.period_start, since)
      )
    )
    .orderBy(desc(microbackend_usage.period_start))
    .limit(limit)
}
