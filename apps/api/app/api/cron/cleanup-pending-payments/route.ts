import { type NextRequest, NextResponse } from "next/server"
import { db } from "@playkit/db"
import { sql } from "@playkit/db/orm"
import { pending_payments } from "@playkit/db/schema"
import { eq, and, lt, inArray, or } from "@playkit/db/orm"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

/**
 * Cron job to cleanup expired pending payments
 *
 * This endpoint should be called periodically (e.g., daily) to:
 * 1. Mark expired pending payments as 'expired'
 * 2. Optionally delete old completed/failed/expired records
 *
 * Configure in vercel.json:
 * {
 *   "crons": [{
 *     "path": "/api/cron/cleanup-pending-payments",
 *     "schedule": "0 2 * * *"  // Run daily at 2 AM
 *   }]
 * }
 */
export async function POST(request: NextRequest) {
  try {
    // Verify this is a legitimate cron request (Vercel adds this header)
    const authHeader = request.headers.get("authorization")
    const cronSecret = process.env.CRON_SECRET

    // Optional: Verify cron secret if configured
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      console.error("Unauthorized cron request")
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.CRON_UNAUTHORIZED), code: ERROR_CODES.CRON_UNAUTHORIZED }, { status: 401 })
    }

    console.log("[CRON] Starting cleanup of expired pending payments...")

    // 1️⃣ Mark expired pending payments as 'expired'
    const now = new Date()
    const expiredResult = await db
      .update(pending_payments)
      .set({ status: 'expired' })
      .where(
        and(
          eq(pending_payments.status, 'pending'),
          lt(pending_payments.expires_at, now.toISOString())
        )
      )
      .returning({
        id: pending_payments.id,
        session_id: pending_payments.session_id,
        user_id: pending_payments.user_id,
        amount: pending_payments.amount,
        currency: pending_payments.currency
      })

    console.log(`[CRON] Marked ${expiredResult.length} payments as expired`)

    if (expiredResult.length > 0) {
      expiredResult.forEach(payment => {
        console.log(`  - Session ${payment.session_id}: User ${payment.user_id}, ${payment.currency.toUpperCase()} ${payment.amount}`)
      })
    }

    // 2️⃣ Delete old completed/failed/expired records (older than 90 days)
    const ninetyDaysAgo = new Date()
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90)

    const deleteResult = await db
      .delete(pending_payments)
      .where(
        and(
          inArray(pending_payments.status, ['completed', 'failed', 'expired']),
          or(
            lt(pending_payments.completed_at, ninetyDaysAgo.toISOString()),
            lt(pending_payments.expires_at, ninetyDaysAgo.toISOString())
          )
        )
      )
      .returning({
        id: pending_payments.id,
        session_id: pending_payments.session_id,
        status: pending_payments.status
      })

    console.log(`[CRON] Deleted ${deleteResult.length} old payment records (90+ days)`)

    // 3️⃣ Get statistics
    const stats = await db.execute(sql`
      SELECT
        status,
        COUNT(*) as count,
        SUM(amount) as total_amount
      FROM ${pending_payments}
      GROUP BY status
    `)

    console.log("[CRON] Current pending_payments statistics:")
    stats.rows.forEach((stat: any) => {
      console.log(`  - ${stat.status}: ${stat.count} records, total: ${stat.total_amount || 0}`)
    })

    return NextResponse.json({
      success: true,
      expired: expiredResult.length,
      deleted: deleteResult.length,
      statistics: stats.rows,
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    console.error("[CRON] Error cleaning up pending payments:", error)
    await captureApiError(error, "/api/cron/cleanup-pending-payments", "POST")
    return NextResponse.json(
      {
        error: "Cleanup failed",
        details: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 500 }
    )
  }
}

// Also support GET for manual triggering
export async function GET(request: NextRequest) {
  return POST(request)
}
