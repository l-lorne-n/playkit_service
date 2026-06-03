import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { captureApiError } from "@playkit/common/sentry"
import { db, createAdminAction } from "@playkit/db"
import { recharge_promotions } from "@playkit/db/schema"
import { desc, eq } from "@playkit/db/orm"

// GET - 获取所有充值活动
export async function GET() {
  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const promotions = await db
      .select()
      .from(recharge_promotions)
      .orderBy(desc(recharge_promotions.created_at))

    return NextResponse.json({
      success: true,
      promotions
    }, { status: 200 })

  } catch (error) {
    console.error("Error fetching promotions:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/recharge-promotions", "GET")
    return NextResponse.json(
      { error: "获取充值活动失败" },
      { status: 500 }
    )
  }
}

// POST - 创建新的充值活动
export async function POST(request: NextRequest) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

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

    // 验证活动类型
    if (!['first_recharge', 'cumulative', 'time_limited', 'special'].includes(promotion_type)) {
      return NextResponse.json({
        success: false,
        error: "无效的活动类型"
      }, { status: 400 })
    }

    // 验证至少有一种优惠方式
    if (!discount_rate && !discount_amount) {
      return NextResponse.json({
        success: false,
        error: "折扣率和固定优惠金额至少需要设置一个"
      }, { status: 400 })
    }

    // 检查名称是否已存在
    const existing = await db
      .select({ id: recharge_promotions.id })
      .from(recharge_promotions)
      .where(eq(recharge_promotions.name, name))

    if (existing.length > 0) {
      return NextResponse.json({
        success: false,
        error: "活动名称已存在"
      }, { status: 400 })
    }

    // 创建充值活动
    const result = await db
      .insert(recharge_promotions)
      .values({
        name,
        display_name,
        description,
        promotion_type,
        discount_rate: discount_rate ? String(discount_rate) : null,
        discount_amount: discount_amount ? String(discount_amount) : null,
        max_discount: max_discount ? String(max_discount) : null,
        min_amount: min_amount ? String(min_amount) : null,
        is_active: is_active !== false,
        valid_from,
        valid_until,
        metadata
      })
      .returning()

    await createAdminAction(adminUserId, "recharge_promotion_create", "recharge_promotion", result[0].id, {
      actorRole: adminRole,
      name,
      promotionType: promotion_type,
      isActive: is_active !== false,
    })

    return NextResponse.json({
      success: true,
      promotion: result[0],
      message: "充值活动创建成功"
    }, { status: 201 })

  } catch (error) {
    console.error("Error creating promotion:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/recharge-promotions", "POST")
    return NextResponse.json({
      success: false,
      error: "创建充值活动失败"
    }, { status: 500 })
  }
}
