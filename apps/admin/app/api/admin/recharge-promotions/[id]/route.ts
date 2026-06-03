import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { captureApiError } from "@playkit/common/sentry"
import { db, createAdminAction } from "@playkit/db"
import { recharge_promotions } from "@playkit/db/schema"
import { eq, and, ne, sql } from "@playkit/db/orm"

// PUT - 更新充值活动
export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    // Await params for Next.js 15+
    const params = await context.params
    const promotionId = params.id

    const {
      name,
      display_name,
      description,
      promotion_type,
      discount_rate,
      discount_amount,
      max_discount,
      min_amount,
      is_active,
      valid_from,
      valid_until,
      metadata = {}
    } = await request.json()

    // 验证必填字段
    if (!name || !display_name || !promotion_type) {
      return NextResponse.json({
        success: false,
        error: "缺少必填字段"
      }, { status: 400 })
    }

    // 检查名称是否与其他活动重复
    const existing = await db
      .select({ id: recharge_promotions.id })
      .from(recharge_promotions)
      .where(and(
        eq(recharge_promotions.name, name),
        ne(recharge_promotions.id, promotionId)
      ))

    if (existing.length > 0) {
      return NextResponse.json({
        success: false,
        error: "活动名称已存在"
      }, { status: 400 })
    }

    // 更新充值活动
    const result = await db
      .update(recharge_promotions)
      .set({
        name,
        display_name,
        description,
        promotion_type,
        discount_rate: discount_rate ? String(discount_rate) : null,
        discount_amount: discount_amount ? String(discount_amount) : null,
        max_discount: max_discount ? String(max_discount) : null,
        min_amount: min_amount ? String(min_amount) : null,
        is_active,
        valid_from,
        valid_until,
        metadata,
        updated_at: sql`CURRENT_TIMESTAMP`
      })
      .where(eq(recharge_promotions.id, promotionId))
      .returning()

    if (result.length === 0) {
      return NextResponse.json({
        success: false,
        error: "活动不存在"
      }, { status: 404 })
    }

    await createAdminAction(adminUserId, "recharge_promotion_update", "recharge_promotion", promotionId, {
      actorRole: adminRole,
      name,
      isActive: is_active,
    })

    return NextResponse.json({
      success: true,
      promotion: result[0],
      message: "充值活动更新成功"
    }, { status: 200 })

  } catch (error) {
    console.error("Error updating promotion:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/recharge-promotions/[id]", "PUT")
    return NextResponse.json({
      success: false,
      error: "更新充值活动失败"
    }, { status: 500 })
  }
}

// DELETE - 删除充值活动
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    // Await params for Next.js 15+
    const params = await context.params
    const promotionId = params.id

    const result = await db
      .delete(recharge_promotions)
      .where(eq(recharge_promotions.id, promotionId))
      .returning()

    if (result.length === 0) {
      return NextResponse.json({
        success: false,
        error: "活动不存在"
      }, { status: 404 })
    }

    await createAdminAction(adminUserId, "recharge_promotion_delete", "recharge_promotion", promotionId, {
      actorRole: adminRole,
    })

    return NextResponse.json({
      success: true,
      message: "充值活动删除成功"
    }, { status: 200 })

  } catch (error) {
    console.error("Error deleting promotion:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/recharge-promotions/[id]", "DELETE")
    return NextResponse.json({
      success: false,
      error: "删除充值活动失败"
    }, { status: 500 })
  }
}
