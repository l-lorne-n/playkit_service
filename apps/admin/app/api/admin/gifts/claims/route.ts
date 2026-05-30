import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { captureApiError } from "@playkit/common/sentry"
import { db } from "@playkit/db"
import { developer_gift_claims, developer_gift_types } from "@playkit/db/schema"
import { desc, sql } from "@playkit/db/orm"

// GET - 获取所有礼物领取记录
export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const limit = parseInt(searchParams.get('limit') || '100')
    const offset = parseInt(searchParams.get('offset') || '0')

    const claims = await db.execute(sql`
      SELECT
        gc.*,
        json_build_object(
          'id', gt.id,
          'name', gt.name,
          'display_name', gt.display_name,
          'description', gt.description,
          'gift_type', gt.gift_type,
          'amount', gt.amount
        ) as gift_type
      FROM developer_gift_claims gc
      JOIN developer_gift_types gt ON gc.gift_type_id = gt.id
      ORDER BY gc.claimed_at DESC
      LIMIT ${limit}
      OFFSET ${offset}
    `)

    // 获取用户邮箱信息（如果可能的话）
    // 这需要通过Clerk API获取，但为了简化，我们先返回不包含邮箱的数据
    const claimsWithDetails = claims.rows.map((claim: any) => ({
      ...claim,
      user_email: null // 可以后续通过Clerk API获取
    }))

    return NextResponse.json({
      success: true,
      claims: claimsWithDetails,
      total: claims.rows.length
    }, { status: 200 })

  } catch (error) {
    console.error("Error fetching gift claims:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/gifts/claims", "GET")
    return NextResponse.json(
      { error: "获取领取记录失败" },
      { status: 500 }
    )
  }
}