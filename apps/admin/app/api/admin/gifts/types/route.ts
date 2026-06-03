import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { captureApiError } from "@playkit/common/sentry"
import { db, createAdminAction } from "@playkit/db"
import { developer_gift_types } from "@playkit/db/schema"
import { desc, eq, sql } from "@playkit/db/orm"

// GET - 获取所有礼物类型
export async function GET() {
  try {
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const giftTypes = await db
      .select()
      .from(developer_gift_types)
      .orderBy(desc(developer_gift_types.created_at))

    return NextResponse.json({
      success: true,
      giftTypes
    }, { status: 200 })

  } catch (error) {
    console.error("Error fetching gift types:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/gifts/types", "GET")
    return NextResponse.json(
      { error: "获取礼物类型失败" },
      { status: 500 }
    )
  }
}

// POST - 创建新的礼物类型
export async function POST(request: NextRequest) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const {
      name,
      display_name,
      description,
      gift_type,
      amount,
      auto_claim,
      is_active,
      claim_condition = {},
      metadata = {}
    } = await request.json()

    // 验证必填字段
    if (!name || !display_name || !gift_type) {
      return NextResponse.json({ 
        success: false,
        error: "缺少必填字段" 
      }, { status: 400 })
    }

    // 验证礼物类型
    if (!['balance', 'credits', 'features'].includes(gift_type)) {
      return NextResponse.json({ 
        success: false,
        error: "无效的礼物类型" 
      }, { status: 400 })
    }

    // 检查名称是否已存在
    const existing = await db
      .select({ id: developer_gift_types.id })
      .from(developer_gift_types)
      .where(eq(developer_gift_types.name, name))

    if (existing.length > 0) {
      return NextResponse.json({
        success: false,
        error: "礼物名称已存在"
      }, { status: 400 })
    }

    // 创建礼物类型
    const result = await db
      .insert(developer_gift_types)
      .values({
        name,
        display_name,
        description,
        gift_type,
        amount: String(amount || 0),
        auto_claim: auto_claim || false,
        is_active: is_active !== false,
        claim_condition,
        metadata
      })
      .returning()

    await createAdminAction(adminUserId, "gift_type_create", "gift_type", result[0].id, {
      actorRole: adminRole,
      name,
      giftType: gift_type,
      amount: String(amount || 0),
    })

    return NextResponse.json({
      success: true,
      giftType: result[0],
      message: "礼物类型创建成功"
    }, { status: 201 })

  } catch (error) {
    console.error("Error creating gift type:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/gifts/types", "POST")
    return NextResponse.json({
      success: false,
      error: "创建礼物类型失败"
    }, { status: 500 })
  }
}