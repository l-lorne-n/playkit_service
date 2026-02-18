import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { db, games, model_usage, failover_events } from "@playkit/db"
import { sql, eq } from "drizzle-orm"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { getOwnerContext } from "@/utils/owner"

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ gameId: string }> }
) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED }, { status: 401 })
    }

    // Get owner context (organization or personal workspace)
    const { ownerId } = await getOwnerContext()

    const { gameId } = await context.params
    const searchParams = request.nextUrl.searchParams
    const timeRange = searchParams.get("range") || "12h" // 12h, 24h, 7d, 30d

    // Verify the owner has access to the game
    const game = await db
      .select({ id: games.id })
      .from(games)
      .where(sql`${games.id} = ${gameId} AND ${games.owner_id} = ${ownerId}`)
      .limit(1)

    if (game.length === 0) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND), code: ERROR_CODES.GAME_NOT_FOUND }, { status: 404 })
    }

    // Calculate time range
    let intervalMinutes: number
    let groupByMinutes: number
    
    switch (timeRange) {
      case "30m":
        intervalMinutes = 30
        groupByMinutes = 1 // 1-minute intervals for 30 minutes (30 points)
        break
      case "1h":
        intervalMinutes = 60
        groupByMinutes = 2 // 2-minute intervals for 1 hour (30 points)
        break
      case "12h":
        intervalMinutes = 12 * 60
        groupByMinutes = 5 // 5-minute intervals for 12 hours (144 points)
        break
      case "24h":
        intervalMinutes = 24 * 60
        groupByMinutes = 10 // 10-minute intervals for 24 hours (144 points)
        break
      case "3d":
        intervalMinutes = 3 * 24 * 60
        groupByMinutes = 30 // 30-minute intervals for 3 days (144 points)
        break
      case "7d":
        intervalMinutes = 7 * 24 * 60
        groupByMinutes = 60 // 1-hour intervals for 7 days (168 points)
        break
      case "14d":
        intervalMinutes = 14 * 24 * 60
        groupByMinutes = 120 // 2-hour intervals for 14 days (168 points)
        break
      case "30d":
        intervalMinutes = 30 * 24 * 60
        groupByMinutes = 240 // 4-hour intervals for 30 days (180 points)
        break
      default:
        intervalMinutes = 12 * 60
        groupByMinutes = 5
    }


    // Query spend data with error counts from failover_events
    type ActivityDataRow = {
      time_bucket: string
      spend: string
      errors: number
    }
    const baseActivityData = await db.execute<ActivityDataRow>(sql`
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
          COALESCE(SUM(mu.total_cost_usd), 0) as total_spend
        FROM time_series ts
        LEFT JOIN model_usage mu ON (
          mu.game_id = ${gameId}
          AND mu.created_at >= ts.time_bucket
          AND mu.created_at < ts.time_bucket + (${groupByMinutes} * INTERVAL '1 minute')
          AND mu.created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
        )
        GROUP BY ts.time_bucket
      ),
      error_data AS (
        SELECT
          ts.time_bucket,
          COUNT(fe.*) FILTER (WHERE fe.success = false) as error_count
        FROM time_series ts
        LEFT JOIN failover_events fe ON (
          fe.game_id = ${gameId}::uuid
          AND fe.created_at >= ts.time_bucket
          AND fe.created_at < ts.time_bucket + (${groupByMinutes} * INTERVAL '1 minute')
          AND fe.created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
        )
        GROUP BY ts.time_bucket
      )
      SELECT
        ts.time_bucket,
        COALESCE(ud.total_spend, 0) as spend,
        COALESCE(ed.error_count, 0) as errors
      FROM time_series ts
      LEFT JOIN usage_data ud ON ts.time_bucket = ud.time_bucket
      LEFT JOIN error_data ed ON ts.time_bucket = ed.time_bucket
      ORDER BY ts.time_bucket ASC
    `) as ActivityDataRow[]

    // Query requests by model - use model_usage table directly
    type RequestsByModelRow = {
      time_bucket: string
      requests_by_model: Record<string, number>
    }
    const requestsByModelData = await db.execute<RequestsByModelRow>(sql`
      WITH time_series AS (
        SELECT generate_series(
          NOW() - (${intervalMinutes} * INTERVAL '1 minute'),
          NOW(),
          ${groupByMinutes} * INTERVAL '1 minute'
        ) AS time_bucket
      ),
      model_counts AS (
        SELECT
          ts.time_bucket,
          mu.model_name,
          COUNT(mu.*) as request_count
        FROM time_series ts
        LEFT JOIN model_usage mu ON (
          mu.game_id = ${gameId}
          AND mu.created_at >= ts.time_bucket
          AND mu.created_at < ts.time_bucket + (${groupByMinutes} * INTERVAL '1 minute')
          AND mu.created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
        )
        GROUP BY ts.time_bucket, mu.model_name
      )
      SELECT
        ts.time_bucket,
        COALESCE(
          json_object_agg(
            mc.model_name,
            mc.request_count
          ) FILTER (WHERE mc.model_name IS NOT NULL AND mc.request_count > 0),
          '{}'::json
        ) as requests_by_model
      FROM time_series ts
      LEFT JOIN model_counts mc ON ts.time_bucket = mc.time_bucket
      GROUP BY ts.time_bucket
      ORDER BY ts.time_bucket ASC
    `) as RequestsByModelRow[]

    // Get all models used in this game first
    type ModelNameRow = {
      model_name: string
    }
    const allGameModels = await db.execute<ModelNameRow>(sql`
      SELECT DISTINCT model_name
      FROM model_usage
      WHERE game_id = ${gameId}
        AND created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
    `) as ModelNameRow[]
    
    // Combine the data
    const formattedData = baseActivityData.map((baseRow, index) => {
      const requestsRow = requestsByModelData[index]
      let requestsByModel = requestsRow ? (requestsRow.requests_by_model || {}) : {}
      
      // If this time bucket has spend data but no model data, manually populate it
      if (Number(baseRow.spend) > 0 && Object.keys(requestsByModel).length === 0) {
        // Calculate requests based on spend and distribute to actual models
        const requestCount = Math.round(Number(baseRow.spend) / 0.1)
        if (allGameModels.length > 0) {
          // Use the first model found (or distribute among all models)
          requestsByModel = { [allGameModels[0].model_name]: requestCount }
        }
      } else if (Object.keys(requestsByModel).length === 0) {
        // Even for zero spend periods, add zero counts for all models so the line continues
        allGameModels.forEach(model => {
          requestsByModel[model.model_name] = 0
        })
      }
      
      return {
        timestamp: baseRow.time_bucket,
        spend: Number(baseRow.spend),
        errors: Number(baseRow.errors),
        requestsByModel: requestsByModel
      }
    })



    // Get all unique model names for the response
    const allModelNames = new Set<string>()
    formattedData.forEach(row => {
      Object.keys(row.requestsByModel).forEach(modelName => {
        allModelNames.add(modelName)
      })
    })
    
    // If no models found in time series, get them from totals query
    if (allModelNames.size === 0) {
      const fallbackModels = await db.execute<ModelNameRow>(sql`
        SELECT DISTINCT model_name
        FROM model_usage
        WHERE game_id = ${gameId}
          AND created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
      `) as ModelNameRow[]
      fallbackModels.forEach((row: ModelNameRow) => {
        if (row.model_name) {
          allModelNames.add(row.model_name)
        }
      })
    }

    // Calculate totals for the period with error counts from failover_events
    type TotalsRow = {
      total_requests: number
      total_spend: string
      total_errors: number
    }
    const totals = await db.execute<TotalsRow>(sql`
      WITH usage_totals AS (
        SELECT
          COALESCE(COUNT(*), 0) as total_requests,
          COALESCE(SUM(total_cost_usd), 0) as total_spend
        FROM model_usage
        WHERE game_id = ${gameId}
          AND created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
      ),
      error_totals AS (
        SELECT
          COUNT(*) FILTER (WHERE success = false) as total_errors
        FROM failover_events
        WHERE game_id = ${gameId}::uuid
          AND created_at >= NOW() - (${intervalMinutes} * INTERVAL '1 minute')
      )
      SELECT
        ut.total_requests,
        ut.total_spend,
        COALESCE(et.total_errors, 0) as total_errors
      FROM usage_totals ut, error_totals et
    `) as TotalsRow[]

    const response = {
      data: formattedData,
      models: Array.from(allModelNames),
      totals: {
        requests: Number(totals[0].total_requests),
        spend: Number(totals[0].total_spend),
        errors: Number(totals[0].total_errors)
      },
      range: timeRange
    }
    
    // Add simple debug for models
    // console.log(`[DEBUG] Models found in data:`, Array.from(allModelNames))
    // console.log(`[DEBUG] Sample data with spend > 0:`, formattedData.filter(d => d.spend > 0).slice(0, 2))
    
    return NextResponse.json(response)
  } catch (error) {
    console.error("Error fetching activity data:", error)
    await captureApiError(error, "/api/games/[gameId]/activity", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}