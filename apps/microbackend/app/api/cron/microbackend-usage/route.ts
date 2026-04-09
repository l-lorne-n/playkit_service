import { NextRequest, NextResponse } from "next/server"
import { mbDb, developer_blob_metadata, workflow_executions, workflow_definitions, microbackend_usage } from "@playkit/microbackend-db"
import { eq, and, gte, sql, isNull, count as countFn } from "@playkit/db/orm"
import { chargeWallet } from "@playkit/db"
import { countAllDocuments } from "@/lib/microbackend/storage/document-store"
import { captureApiError } from "@playkit/common/sentry"

// Pricing per day
const PRICING = {
  DOCUMENT_PER_1000_PER_DAY: 0.001,
  BLOB_PER_GB_PER_DAY: 0.01,
  EXECUTION_PER_CALL: 0.001,
}

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization')
    const cronSecret = process.env.CRON_SECRET

    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    console.log("[CRON] Starting microbackend usage aggregation...")

    const now = new Date()
    const periodStart = new Date(now)
    periodStart.setDate(periodStart.getDate() - 1)
    periodStart.setHours(0, 0, 0, 0)
    const periodEnd = new Date(periodStart)
    periodEnd.setDate(periodEnd.getDate() + 1)

    // Get all active games with microbackend workflows
    const activeGames = await mbDb
      .selectDistinct({ game_id: workflow_definitions.game_id, owner_id: workflow_definitions.owner_id })
      .from(workflow_definitions)
      .where(isNull(workflow_definitions.deleted_at))

    let totalCharges = 0
    const results: Array<{ gameId: string; totalCost: number }> = []

    for (const game of activeGames) {
      let gameCost = 0

      // 1. Count documents (MongoDB)
      const docCount = await countAllDocuments(game.game_id)
      const docCost = (docCount / 1000) * PRICING.DOCUMENT_PER_1000_PER_DAY

      if (docCount > 0) {
        await mbDb.insert(microbackend_usage).values({
          game_id: game.game_id,
          owner_id: game.owner_id,
          usage_type: 'storage_document',
          quantity: String(docCount),
          unit: 'count',
          cost_usd: String(docCost),
          period_start: periodStart.toISOString(),
          period_end: periodEnd.toISOString(),
        })
        gameCost += docCost
      }

      // 2. Sum blob storage
      const blobSizeResult = await mbDb
        .select({ total: sql<number>`COALESCE(SUM(size_bytes), 0)` })
        .from(developer_blob_metadata)
        .where(
          and(
            eq(developer_blob_metadata.game_id, game.game_id),
            isNull(developer_blob_metadata.deleted_at)
          )
        )
      const totalBytes = Number(blobSizeResult[0]?.total ?? 0)
      const totalGb = totalBytes / (1024 * 1024 * 1024)
      const blobCost = totalGb * PRICING.BLOB_PER_GB_PER_DAY

      if (totalBytes > 0) {
        await mbDb.insert(microbackend_usage).values({
          game_id: game.game_id,
          owner_id: game.owner_id,
          usage_type: 'storage_blob',
          quantity: String(totalBytes),
          unit: 'bytes',
          cost_usd: String(blobCost),
          period_start: periodStart.toISOString(),
          period_end: periodEnd.toISOString(),
        })
        gameCost += blobCost
      }

      // 3. Count workflow executions in period
      const execCountResult = await mbDb
        .select({ count: countFn() })
        .from(workflow_executions)
        .where(
          and(
            eq(workflow_executions.game_id, game.game_id),
            gte(workflow_executions.created_at, periodStart.toISOString())
          )
        )
      const execCount = Number(execCountResult[0]?.count ?? 0)
      const execCost = execCount * PRICING.EXECUTION_PER_CALL

      if (execCount > 0) {
        await mbDb.insert(microbackend_usage).values({
          game_id: game.game_id,
          owner_id: game.owner_id,
          usage_type: 'workflow_execution',
          quantity: String(execCount),
          unit: 'execution',
          cost_usd: String(execCost),
          period_start: periodStart.toISOString(),
          period_end: periodEnd.toISOString(),
        })
        gameCost += execCost
      }

      // 4. Charge wallet if cost > 0
      if (gameCost > 0.000001) {
        await chargeWallet(game.owner_id, gameCost, {
          gameId: game.game_id,
          modelName: 'microbackend',
          provider: 'microbackend',
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          description: `Microbackend daily usage: ${docCount} docs, ${(totalGb).toFixed(4)}GB storage, ${execCount} executions`,
          isDeveloperContext: true,
        })
        totalCharges += gameCost
        results.push({ gameId: game.game_id, totalCost: gameCost })
      }
    }

    console.log(`[CRON] Microbackend usage: charged ${results.length} games, total $${totalCharges.toFixed(6)}`)

    return NextResponse.json({
      success: true,
      gamesProcessed: activeGames.length,
      gamesCharged: results.length,
      totalChargesUsd: totalCharges,
      results,
      timestamp: now.toISOString(),
    })
  } catch (error) {
    console.error("[CRON] Failed to aggregate microbackend usage:", error)
    await captureApiError(error, "/api/cron/microbackend-usage", "GET")
    return NextResponse.json({ error: "Failed to aggregate usage" }, { status: 500 })
  }
}
