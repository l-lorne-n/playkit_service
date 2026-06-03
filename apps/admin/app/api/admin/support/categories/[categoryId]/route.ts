import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { db, createAdminAction } from "@playkit/db"
import { sql, eq } from "@playkit/db/orm"
import { ticket_categories, tickets } from "@playkit/db/schema"
import { captureApiError } from "@playkit/common/sentry"

// PUT /api/admin/support/categories/[categoryId] - 更新分类
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ categoryId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    const { categoryId } = await params
    const body = await request.json()
    const { name, description, icon, color, sort_order, is_active } = body

    if (!name || !description) {
      return NextResponse.json(
        { error: "分类名称和描述是必需的" },
        { status: 400 }
      )
    }

    const result = await db
      .update(ticket_categories)
      .set({
        name,
        description,
        icon: icon || 'Tag',
        color: color || '#3B82F6',
        sort_order: sort_order || 999,
        is_active: is_active !== undefined ? is_active : true,
        updated_at: sql`NOW()`,
      })
      .where(eq(ticket_categories.id, categoryId))
      .returning()

    if (result.length === 0) {
      return NextResponse.json(
        { error: "分类不存在" },
        { status: 404 }
      )
    }

    console.log(`[ADMIN] Updated category ${categoryId} by ${userId}`)

    await createAdminAction(userId, "ticket_category_update", "ticket_category", categoryId, {
      actorRole: userRole,
      name,
      isActive: is_active !== undefined ? is_active : true,
    })

    return NextResponse.json({
      success: true,
      message: "分类更新成功",
      category: result[0]
    })

  } catch (error) {
    console.error("[ADMIN] Failed to update category:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }

    if (error instanceof Error && error.message.includes('duplicate key')) {
      return NextResponse.json(
        { error: "该分类名称已存在" },
        { status: 400 }
      )
    }

    await captureApiError(error, "/api/admin/support/categories/[categoryId]", "PUT")
    return NextResponse.json(
      { error: "Failed to update category" },
      { status: 500 }
    )
  }
}

// DELETE /api/admin/support/categories/[categoryId] - 删除分类
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ categoryId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    const { categoryId } = await params

    // 检查分类是否存在以及是否有关联的工单
    const categoryCheck = await db.execute<{
      id: string
      name: string
      ticket_count: string
    }>(sql`
      SELECT
        c.id,
        c.name,
        COUNT(t.id) as ticket_count
      FROM ticket_categories c
      LEFT JOIN tickets t ON t.category_id = c.id
      WHERE c.id = ${categoryId}
      GROUP BY c.id, c.name
    `)

    if (categoryCheck.rows.length === 0) {
      return NextResponse.json(
        { error: "分类不存在" },
        { status: 404 }
      )
    }

    const ticketCount = Number(categoryCheck.rows[0].ticket_count)

    if (ticketCount > 0) {
      // 如果有关联工单，不能删除，只能禁用
      const result = await db
        .update(ticket_categories)
        .set({
          is_active: false,
          updated_at: sql`NOW()`,
        })
        .where(eq(ticket_categories.id, categoryId))
        .returning()

      console.log(`[ADMIN] Deactivated category ${categoryId} (has ${ticketCount} tickets) by ${userId}`)

      await createAdminAction(userId, "ticket_category_disable", "ticket_category", categoryId, {
        actorRole: userRole,
        reason: "has_tickets",
        ticketCount,
      })

      return NextResponse.json({
        success: true,
        message: `分类已禁用（因为有 ${ticketCount} 个关联工单）`,
        category: result[0]
      })
    } else {
      // 没有关联工单，可以直接删除
      await db
        .delete(ticket_categories)
        .where(eq(ticket_categories.id, categoryId))

      console.log(`[ADMIN] Deleted category ${categoryId} by ${userId}`)

      await createAdminAction(userId, "ticket_category_delete", "ticket_category", categoryId, {
        actorRole: userRole,
      })

      return NextResponse.json({
        success: true,
        message: "分类删除成功"
      })
    }

  } catch (error) {
    console.error("[ADMIN] Failed to delete category:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/support/categories/[categoryId]", "DELETE")
    return NextResponse.json(
      { error: "Failed to delete category" },
      { status: 500 }
    )
  }
}