import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { captureApiError } from "@playkit/common/sentry"
import { db, createAdminAction } from "@playkit/db"
import { developer_gift_types, developer_gift_claims } from "@playkit/db/schema"
import { eq, and, ne, sql } from "@playkit/db/orm"

// PUT - 更新礼物类型
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { id } = await params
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

    // 检查礼物类型是否存在
    const existing = await db
      .select({ id: developer_gift_types.id })
      .from(developer_gift_types)
      .where(eq(developer_gift_types.id, id))

    if (existing.length === 0) {
      return NextResponse.json({
        success: false,
        error: "礼物类型不存在"
      }, { status: 404 })
    }

    // 检查名称是否与其他礼物冲突
    const nameConflict = await db
      .select({ id: developer_gift_types.id })
      .from(developer_gift_types)
      .where(and(
        eq(developer_gift_types.name, name),
        ne(developer_gift_types.id, id)
      ))

    if (nameConflict.length > 0) {
      return NextResponse.json({
        success: false,
        error: "礼物名称已被其他礼物使用"
      }, { status: 400 })
    }

    // 更新礼物类型
    const result = await db
      .update(developer_gift_types)
      .set({
        name,
        display_name,
        description,
        gift_type,
        amount: String(amount || 0),
        auto_claim: auto_claim || false,
        is_active: is_active !== false,
        claim_condition,
        metadata,
        updated_at: sql`CURRENT_TIMESTAMP`
      })
      .where(eq(developer_gift_types.id, id))
      .returning()

    await createAdminAction(adminUserId, "gift_type_update", "gift_type", id, {
      actorRole: adminRole,
      name,
      giftType: gift_type,
      isActive: is_active !== false,
    })

    return NextResponse.json({
      success: true,
      giftType: result[0],
      message: "礼物类型更新成功"
    }, { status: 200 })

  } catch (error) {
    console.error("Error updating gift type:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/gifts/types/[id]", "PUT")
    return NextResponse.json({
      success: false,
      error: "更新礼物类型失败"
    }, { status: 500 })
  }
}

// DELETE - 删除礼物类型
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { id } = await params

    // 检查礼物类型是否存在
    const existing = await db
      .select({ id: developer_gift_types.id })
      .from(developer_gift_types)
      .where(eq(developer_gift_types.id, id))

    if (existing.length === 0) {
      return NextResponse.json({
        success: false,
        error: "礼物类型不存在"
      }, { status: 404 })
    }

    // 检查是否有关联的领取记录
    const claims = await db
      .select({ id: developer_gift_claims.id })
      .from(developer_gift_claims)
      .where(eq(developer_gift_claims.gift_type_id, id))
      .limit(1)

    if (claims.length > 0) {
      // 如果有领取记录，只是禁用而不是删除
      await db
        .update(developer_gift_types)
        .set({
          is_active: false,
          updated_at: sql`CURRENT_TIMESTAMP`
        })
        .where(eq(developer_gift_types.id, id))

      await createAdminAction(adminUserId, "gift_type_disable", "gift_type", id, {
        actorRole: adminRole,
        reason: "has_claims",
      })

      return NextResponse.json({
        success: true,
        message: "礼物类型已禁用（因为存在领取记录）"
      }, { status: 200 })
    } else {
      // 如果没有领取记录，可以安全删除
      await db
        .delete(developer_gift_types)
        .where(eq(developer_gift_types.id, id))

      await createAdminAction(adminUserId, "gift_type_delete", "gift_type", id, {
        actorRole: adminRole,
      })

      return NextResponse.json({
        success: true,
        message: "礼物类型已删除"
      }, { status: 200 })
    }

  } catch (error) {
    console.error("Error deleting gift type:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "权限不足" }, { status: 403 })
    }
    await captureApiError(error, "/api/admin/gifts/types/[id]", "DELETE")
    return NextResponse.json({
      success: false,
      error: "删除礼物类型失败"
    }, { status: 500 })
  }
}