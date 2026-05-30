import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@/lib/utils/roles"
import { getOwnerContext } from "@/lib/utils/owner"
import { mbDb, developer_blob_metadata, workflow_executions, workflow_definitions, microbackend_usage } from "@playkit/microbackend-db"
import { eq, and, isNull, gte, desc, sql, count as countFn } from "@playkit/db/orm"
import { countAllDocuments } from "@/lib/microbackend/storage/document-store"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    await getOwnerContext()
    const { gameId } = await params

    // Parallel queries for current totals
    const [documentCount, blobSizeResult, workflowCountResult, execCountResult, recentUsage] =
      await Promise.all([
        // Total documents (MongoDB)
        countAllDocuments(gameId),
        // Total blob storage bytes (PostgreSQL)
        mbDb
          .select({ total: sql<number>`COALESCE(SUM(size_bytes), 0)` })
          .from(developer_blob_metadata)
          .where(
            and(
              eq(developer_blob_metadata.game_id, gameId),
              isNull(developer_blob_metadata.deleted_at)
            )
          ),
        // Total published workflows (PostgreSQL)
        mbDb
          .select({ count: countFn() })
          .from(workflow_definitions)
          .where(
            and(
              eq(workflow_definitions.game_id, gameId),
              eq(workflow_definitions.status, "published"),
              isNull(workflow_definitions.deleted_at)
            )
          ),
        // Total executions last 30 days (PostgreSQL)
        mbDb
          .select({ count: countFn() })
          .from(workflow_executions)
          .where(
            and(
              eq(workflow_executions.game_id, gameId),
              gte(
                workflow_executions.created_at,
                new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
              )
            )
          ),
        // Recent usage records last 7 days (PostgreSQL)
        mbDb
          .select()
          .from(microbackend_usage)
          .where(
            and(
              eq(microbackend_usage.game_id, gameId),
              gte(
                microbackend_usage.period_start,
                new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
              )
            )
          )
          .orderBy(desc(microbackend_usage.period_start))
          .limit(50),
      ])

    const blobBytes = Number(blobSizeResult[0]?.total ?? 0)
    const workflowCount = Number(workflowCountResult[0]?.count ?? 0)
    const executionCount = Number(execCountResult[0]?.count ?? 0)

    // Aggregate recent cost by type
    const costByType: Record<string, number> = {}
    for (const row of recentUsage) {
      const type = row.usage_type
      costByType[type] = (costByType[type] ?? 0) + Number(row.cost_usd)
    }

    return NextResponse.json({
      documents: {
        count: documentCount,
      },
      blobs: {
        bytes: blobBytes,
        formattedSize: formatBytes(blobBytes),
      },
      workflows: {
        published: workflowCount,
      },
      executions: {
        count30d: executionCount,
      },
      costs: {
        last7d: costByType,
        totalLast7d: Object.values(costByType).reduce((a, b) => a + b, 0),
      },
      recentUsage: recentUsage.map((r) => ({
        type: r.usage_type,
        quantity: r.quantity,
        unit: r.unit,
        costUsd: r.cost_usd,
        periodStart: r.period_start,
        periodEnd: r.period_end,
      })),
    })
  } catch (error) {
    console.error("[storage/usage] GET error:", error instanceof Error ? error.message : error)
    await captureApiError(error, `/api/storage/${(await params).gameId}/usage`, "GET")
    return NextResponse.json({ error: "Failed to fetch usage data" }, { status: 500 })
  }
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B"
  const units = ["B", "KB", "MB", "GB"]
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`
}
