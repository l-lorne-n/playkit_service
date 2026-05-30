import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getTicketStats } from "@playkit/db"
import { db } from "@playkit/db"
import { sql } from "@playkit/db/orm"
import { tickets } from "@playkit/db/schema"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/admin/support/stats - 管理员获取工单统计
export async function GET(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    console.log("[ADMIN] Support stats request from:", userId, "role:", userRole)

    // 获取基础统计数据
    const stats = await getTicketStats()

    // 获取今日活动数据
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)

    const recentActivityResult = await db.execute<{
      today_created: string
      today_resolved: string
      avg_response_time_hours: string | null
    }>(sql`
      SELECT
        COUNT(*) FILTER (WHERE created_at >= ${todayStart.toISOString()}) as today_created,
        COUNT(*) FILTER (WHERE resolved_at >= ${todayStart.toISOString()}) as today_resolved,
        AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600) as avg_response_time_hours
      FROM tickets
      WHERE created_at >= NOW() - INTERVAL '30 days'
    `)

    const recentActivity = recentActivityResult.rows[0]
    const todayCreated = Number(recentActivity.today_created) || 0
    const todayResolved = Number(recentActivity.today_resolved) || 0
    const avgResponseTime = Number(recentActivity.avg_response_time_hours) || 0

    // 计算满意度评分 (模拟数据，实际应该基于用户反馈)
    const satisfactionScore = Math.max(1, Math.min(5, 
      5 - (avgResponseTime / 24) * 2 // 响应时间越长，满意度越低
    ))

    const enhancedStats = {
      ...stats,
      recentActivity: {
        todayCreated,
        todayResolved,
        avgResponseTime: Math.round(avgResponseTime * 10) / 10,
        satisfactionScore: Math.round(satisfactionScore * 10) / 10
      }
    }

    return NextResponse.json(enhancedStats)

  } catch (error) {
    console.error("[ADMIN] Failed to get support stats:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/support/stats", "GET")
    return NextResponse.json(
      { error: "Failed to get support stats" },
      { status: 500 }
    )
  }
}