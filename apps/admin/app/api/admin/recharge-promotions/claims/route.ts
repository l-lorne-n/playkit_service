import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { captureApiError } from "@playkit/common/sentry"
import { db } from "@playkit/db"
import { recharge_promotion_claims, recharge_promotions } from "@playkit/db/schema"
import { desc, sql } from "@playkit/db/orm"

// GET - 获取所有充值活动使用记录
export async function GET() {
  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const claims = await db.execute(sql`
      SELECT
        rpc.*,
        json_build_object(
          'id', rp.id,
          'name', rp.name,
          'display_name', rp.display_name,
          'promotion_type', rp.promotion_type
        ) as promotion
      FROM recharge_promotion_claims rpc
      JOIN recharge_promotions rp ON rpc.promotion_id = rp.id
      ORDER BY rpc.claimed_at DESC
      LIMIT 500
    `)

    return NextResponse.json({
      success: true,
      claims: claims.rows
    }, { status: 200 })

  } catch (error) {
    console.error("Error fetching promotion claims:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/recharge-promotions/claims", "GET")
    return NextResponse.json(
      { error: "获取使用记录失败" },
      { status: 500 }
    )
  }
}
