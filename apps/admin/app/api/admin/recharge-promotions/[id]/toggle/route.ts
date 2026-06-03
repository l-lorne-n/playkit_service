import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { captureApiError } from "@playkit/common/sentry"
import { db, createAdminAction } from "@playkit/db"
import { recharge_promotions } from "@playkit/db/schema"
import { eq, sql } from "@playkit/db/orm"

// PATCH - 切换充值活动启用状态
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    const { id } = await params

    const { is_active } = await request.json()

    if (typeof is_active !== 'boolean') {
      return NextResponse.json({
        success: false,
        error: "is_active 必须是布尔值"
      }, { status: 400 })
    }

    const result = await db
      .update(recharge_promotions)
      .set({
        is_active,
        updated_at: sql`CURRENT_TIMESTAMP`
      })
      .where(eq(recharge_promotions.id, id))
      .returning()

    if (result.length === 0) {
      return NextResponse.json({
        success: false,
        error: "活动不存在"
      }, { status: 404 })
    }

    await createAdminAction(adminUserId, "recharge_promotion_toggle", "recharge_promotion", id, {
      actorRole: adminRole,
      isActive: is_active,
    })

    return NextResponse.json({
      success: true,
      promotion: result[0],
      message: `充值活动已${is_active ? '启用' : '停用'}`
    }, { status: 200 })

  } catch (error) {
    console.error("Error toggling promotion:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/recharge-promotions/[id]/toggle", "PATCH")
    return NextResponse.json({
      success: false,
      error: "更新活动状态失败"
    }, { status: 500 })
  }
}
