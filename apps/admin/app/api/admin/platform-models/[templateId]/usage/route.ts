import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@playkit/auth/server'
import { db } from '@playkit/db'
import { sql, eq } from '@playkit/db/orm'
import { platform_model_templates, model_usage, games } from '@playkit/db/schema'
import { createClerkClient } from '@clerk/nextjs/server'
import { captureApiError } from '@playkit/common/sentry'

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
})

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ templateId: string }> }
) {
  try {
    const { templateId } = await params
    
    // 检查管理员权限
    await requireRole(['administrator', 'super_admin', 'creator'])

    // 获取查询参数
    const { searchParams } = new URL(request.url)
    const timeRange = searchParams.get('timeRange') || 'all' // 'week', 'month', 'all'

    // 构建时间过滤条件
    let timeCondition = ''
    if (timeRange === 'week') {
      timeCondition = "AND mu.created_at >= NOW() - INTERVAL '7 days'"
    } else if (timeRange === 'month') {
      timeCondition = "AND mu.created_at >= NOW() - INTERVAL '30 days'"
    }

    // 获取模板基本信息
    const templateResult = await db
      .select({
        id: platform_model_templates.id,
        model_name: platform_model_templates.model_name,
        provider: platform_model_templates.provider,
        corresponding_model_name: platform_model_templates.corresponding_model_name,
        model_type: platform_model_templates.model_type,
      })
      .from(platform_model_templates)
      .where(eq(platform_model_templates.id, templateId))
      .limit(1)

    if (templateResult.length === 0) {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 })
    }

    const template = templateResult[0]

    // 获取总体统计（从model_usage表）
    const totalStatsResult = await db.execute<{
      active_games: string
      total_calls: string
      total_usd_cost: string
      total_input_tokens: string
      total_output_tokens: string
      first_usage: string | null
      latest_usage: string | null
    }>(sql`
      SELECT
        COUNT(DISTINCT mu.game_id) as active_games,
        COUNT(*) as total_calls,
        COALESCE(SUM(mu.total_cost_usd), 0) as total_usd_cost,
        COALESCE(SUM(mu.prompt_tokens), 0) as total_input_tokens,
        COALESCE(SUM(mu.completion_tokens), 0) as total_output_tokens,
        MIN(mu.created_at) as first_usage,
        MAX(mu.created_at) as latest_usage
      FROM model_usage mu
      WHERE mu.template_id = ${templateId}
        ${sql.raw(timeCondition)}
    `)

    const totalStats = totalStatsResult.rows[0]

    // 获取按游戏分组的使用统计（从model_usage表）
    const gameStatsResult = await db.execute<{
      game_id: string
      game_name: string
      developer_id: string
      calls_count: string
      usd_cost: string
      input_tokens: string
      output_tokens: string
      first_usage: string
      latest_usage: string
    }>(sql`
      SELECT
        g.id as game_id,
        g.name as game_name,
        g.user_id as developer_id,
        COUNT(*) as calls_count,
        COALESCE(SUM(mu.total_cost_usd), 0) as usd_cost,
        COALESCE(SUM(mu.prompt_tokens), 0) as input_tokens,
        COALESCE(SUM(mu.completion_tokens), 0) as output_tokens,
        MIN(mu.created_at) as first_usage,
        MAX(mu.created_at) as latest_usage
      FROM model_usage mu
      JOIN games g ON mu.game_id = g.id
      WHERE mu.template_id = ${templateId}
        ${sql.raw(timeCondition)}
      GROUP BY g.id, g.name, g.user_id
      ORDER BY usd_cost DESC
    `)

    // 获取开发者信息
    const developerIds = gameStatsResult.rows.map(game => game.developer_id).filter(Boolean)
    const developerMap = new Map()
    
    // 使用Clerk获取开发者邮箱
    for (const developerId of developerIds) {
      try {
        const user = await clerkClient.users.getUser(developerId)
        developerMap.set(developerId, user.emailAddresses?.[0]?.emailAddress || 'Unknown')
      } catch (error) {
        console.warn(`Failed to fetch user ${developerId}:`, error)
        developerMap.set(developerId, 'Unknown')
      }
    }

    // 获取最近的使用记录（最多10条，从model_usage表）
    const recentUsageResult = await db.execute<{
      created_at: string
      total_cost_usd: string
      prompt_tokens: number
      completion_tokens: number
      game_name: string
      model_name: string
    }>(sql`
      SELECT
        mu.created_at,
        mu.total_cost_usd,
        mu.prompt_tokens,
        mu.completion_tokens,
        g.name as game_name,
        mu.model_name
      FROM model_usage mu
      JOIN games g ON mu.game_id = g.id
      WHERE mu.template_id = ${templateId}
        ${sql.raw(timeCondition)}
      ORDER BY mu.created_at DESC
      LIMIT 10
    `)

    // 格式化数据
    const gameStats = gameStatsResult.rows.map(game => ({
      gameId: game.game_id,
      gameName: game.game_name,
      developerEmail: developerMap.get(game.developer_id) || 'Unknown',
      callsCount: Number(game.calls_count),
      usdCost: Number(game.usd_cost),
      inputTokens: Number(game.input_tokens),
      outputTokens: Number(game.output_tokens),
      firstUsage: game.first_usage,
      latestUsage: game.latest_usage,
    }))

    const recentUsage = recentUsageResult.rows.map(usage => ({
      timestamp: usage.created_at,
      usdCost: Number(usage.total_cost_usd),
      inputTokens: Number(usage.prompt_tokens),
      outputTokens: Number(usage.completion_tokens),
      gameName: usage.game_name,
      modelName: usage.model_name,
    }))

    return NextResponse.json({
      template: {
        id: template.id,
        modelName: template.model_name,
        provider: template.provider,
        correspondingModelName: template.corresponding_model_name,
        modelType: template.model_type,
      },
      timeRange,
      totalStats: {
        activeGames: Number(totalStats.active_games),
        totalCalls: Number(totalStats.total_calls),
        totalUsdCost: Number(totalStats.total_usd_cost),
        totalInputTokens: Number(totalStats.total_input_tokens),
        totalOutputTokens: Number(totalStats.total_output_tokens),
        firstUsage: totalStats.first_usage,
        latestUsage: totalStats.latest_usage,
      },
      gameStats,
      recentUsage,
    })
  } catch (error) {
    console.error('Failed to get template usage stats:', error)
    await captureApiError(error, "/api/admin/platform-models/[templateId]/usage", "GET")
    return NextResponse.json(
      { error: 'Failed to get template usage statistics' },
      { status: 500 }
    )
  }
}