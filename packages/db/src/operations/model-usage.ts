import { eq, desc, sql, countDistinct, gte, and } from "drizzle-orm"
import { db } from "../drizzle"
import { model_usage } from "../schema/schema"
import { toNumericString, NUMERIC_PRECISION } from "../schema/custom-types"

export interface ModelUsageRecord {
  id: string
  template_id: string
  game_id: string | null
  user_id: string
  model_name: string
  provider: string
  prompt_tokens: number
  completion_tokens: number
  total_tokens: number
  total_cost_usd: string  // Drizzle returns numeric as string
  input_cost_snapshot: string   // Drizzle returns numeric as string
  output_cost_snapshot: string  // Drizzle returns numeric as string
  usd_cost_per_call_snapshot: string // Drizzle returns numeric as string
  discount_rate_snapshot: string     // Drizzle returns numeric as string
  created_at: string | null

  // Multi-provider tracking fields
  requested_model_name: string | null // Original model name requested by client
  actual_template_id: string | null // Actual template used (for multi-provider)
  selection_reason: string | null // Why this template was selected
  request_id: string | null // Correlation ID for cross-system tracing
}

/**
 * 记录模型使用
 */
export async function recordModelUsage(data: {
  templateId: string
  gameId: string | null
  userId: string
  modelName: string
  provider: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  totalCostUsd: number
  inputCostSnapshot: number
  outputCostSnapshot: number
  usdCostPerCallSnapshot: number
  discountRateSnapshot: number
  // Multi-provider tracking (optional for backward compatibility)
  requestedModelName?: string
  actualTemplateId?: string
  selectionReason?: "direct" | "weighted" | "failover" | "global_last_resort" | "circuit_bypassed"
  requestId?: string
}): Promise<ModelUsageRecord> {
  const usageResult = await db
    .insert(model_usage)
    .values({
      template_id: data.templateId,
      game_id: data.gameId,
      user_id: data.userId,
      model_name: data.modelName,
      provider: data.provider,
      prompt_tokens: data.promptTokens,
      completion_tokens: data.completionTokens,
      total_tokens: data.totalTokens,
      total_cost_usd: toNumericString(data.totalCostUsd, NUMERIC_PRECISION.COST),
      input_cost_snapshot: toNumericString(data.inputCostSnapshot, NUMERIC_PRECISION.COST),
      output_cost_snapshot: toNumericString(data.outputCostSnapshot, NUMERIC_PRECISION.COST),
      usd_cost_per_call_snapshot: toNumericString(data.usdCostPerCallSnapshot, NUMERIC_PRECISION.CURRENCY),
      discount_rate_snapshot: toNumericString(data.discountRateSnapshot, NUMERIC_PRECISION.RATE_5_4),
      requested_model_name: data.requestedModelName ?? null,
      actual_template_id: data.actualTemplateId ?? null,
      selection_reason: data.selectionReason ?? null,
      request_id: data.requestId ?? null,
    })
    .returning()

  return usageResult[0] as ModelUsageRecord
}

/**
 * 获取游戏的模型使用记录
 */
export async function getGameModelUsage(
  gameId: string,
  limit = 50,
  offset = 0
): Promise<ModelUsageRecord[]> {
  return await db
    .select()
    .from(model_usage)
    .where(eq(model_usage.game_id, gameId))
    .orderBy(desc(model_usage.created_at))
    .limit(limit)
    .offset(offset) as ModelUsageRecord[]
}

/**
 * 获取模板的使用统计
 */
export async function getTemplateUsageStats(templateId: string) {
  const result = await db
    .select({
      total_calls: sql<number>`COUNT(*)::int`,
      active_games: sql<number>`COUNT(DISTINCT ${model_usage.game_id})::int`,
      total_cost_usd: sql<string>`COALESCE(SUM(${model_usage.total_cost_usd}), 0)`,
      total_input_tokens: sql<number>`COALESCE(SUM(${model_usage.prompt_tokens}), 0)::int`,
      total_output_tokens: sql<number>`COALESCE(SUM(${model_usage.completion_tokens}), 0)::int`,
      first_usage: sql<string>`MIN(${model_usage.created_at})`,
      latest_usage: sql<string>`MAX(${model_usage.created_at})`,
    })
    .from(model_usage)
    .where(eq(model_usage.template_id, templateId))

  return result[0]
}

/**
 * 获取游戏的使用统计（按时间段）
 * 用于 /ai/{gameId}/v2/usage API
 */
export async function getGameUsageStats(gameId: string, days: number) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()

  const [totals, byModel] = await Promise.all([
    db
      .select({
        totalRequests: sql<number>`COUNT(*)::int`,
        totalCostUsd: sql<number>`COALESCE(SUM(${model_usage.total_cost_usd}::numeric), 0)::float`,
        avgCostPerRequest: sql<number>`COALESCE(AVG(${model_usage.total_cost_usd}::numeric), 0)::float`,
        totalInputTokens: sql<number>`COALESCE(SUM(${model_usage.prompt_tokens}), 0)::int`,
        totalOutputTokens: sql<number>`COALESCE(SUM(${model_usage.completion_tokens}), 0)::int`,
      })
      .from(model_usage)
      .where(and(eq(model_usage.game_id, gameId), gte(model_usage.created_at, since))),

    db
      .select({
        modelName: model_usage.model_name,
        requests: sql<number>`COUNT(*)::int`,
        costUsd: sql<number>`COALESCE(SUM(${model_usage.total_cost_usd}::numeric), 0)::float`,
        avgCost: sql<number>`COALESCE(AVG(${model_usage.total_cost_usd}::numeric), 0)::float`,
      })
      .from(model_usage)
      .where(and(eq(model_usage.game_id, gameId), gte(model_usage.created_at, since)))
      .groupBy(model_usage.model_name)
      .orderBy(desc(sql`COUNT(*)`)),
  ])

  const total = totals[0]
  const byModelMap: Record<string, { requests: number; costUsd: number; avgCost: number }> = {}
  for (const row of byModel) {
    byModelMap[row.modelName] = {
      requests: row.requests,
      costUsd: row.costUsd,
      avgCost: row.avgCost,
    }
  }

  return {
    period: `${days}d`,
    totalCostUsd: total?.totalCostUsd ?? 0,
    totalRequests: total?.totalRequests ?? 0,
    avgCostPerRequest: total?.avgCostPerRequest ?? 0,
    totalInputTokens: total?.totalInputTokens ?? 0,
    totalOutputTokens: total?.totalOutputTokens ?? 0,
    byModel: byModelMap,
  }
}
