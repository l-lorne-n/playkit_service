import { NextRequest, NextResponse } from "next/server"
import { expireInactiveTickets } from "@playkit/db/operations/support-system"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/cron/expire-tickets - 工单自动过期任务
export async function GET(request: NextRequest) {
  try {
    // 验证cron授权（可选：添加secret token验证）
    const authHeader = request.headers.get('authorization')
    const cronSecret = process.env.CRON_SECRET
    
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.CRON_UNAUTHORIZED), code: ERROR_CODES.CRON_UNAUTHORIZED }, { status: 401 })
    }

    console.log("[CRON] Starting ticket expiration job...")
    
    // 过期3天未回复的工单
    const expiredCount = await expireInactiveTickets(3)
    
    console.log(`[CRON] Expired ${expiredCount} inactive tickets`)

    return NextResponse.json({
      success: true,
      message: `Successfully expired ${expiredCount} inactive tickets`,
      expiredCount,
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    console.error("[CRON] Failed to expire tickets:", error)
    await captureApiError(error, "/api/cron/expire-tickets", "GET")
    return NextResponse.json(
      { error: "Failed to expire tickets" },
      { status: 500 }
    )
  }
}

// POST method for manual trigger (admin only)
export async function POST(request: NextRequest) {
  try {
    // TODO: 添加管理员权限检查
    
    const body = await request.json()
    const { daysThreshold = 3 } = body

    console.log(`[MANUAL] Starting ticket expiration job with ${daysThreshold} days threshold...`)
    
    const expiredCount = await expireInactiveTickets(daysThreshold)
    
    console.log(`[MANUAL] Expired ${expiredCount} inactive tickets`)

    return NextResponse.json({
      success: true,
      message: `Successfully expired ${expiredCount} inactive tickets`,
      expiredCount,
      daysThreshold,
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    console.error("[MANUAL] Failed to expire tickets:", error)
    await captureApiError(error, "/api/cron/expire-tickets", "POST")
    return NextResponse.json(
      { error: "Failed to expire tickets" },
      { status: 500 }
    )
  }
}