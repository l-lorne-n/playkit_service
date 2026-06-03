import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { db, createAdminAction } from "@playkit/db"
import { sql, eq } from "@playkit/db/orm"
import { ticket_categories } from "@playkit/db/schema"
import { captureApiError } from "@playkit/common/sentry"

// GET /api/admin/support/categories - 管理员获取分类列表
export async function GET(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    console.log("[ADMIN] Categories request from:", userId, "role:", userRole)

    const categories = await db
      .select()
      .from(ticket_categories)
      .where(eq(ticket_categories.is_active, true))
      .orderBy(ticket_categories.sort_order, ticket_categories.name)

    return NextResponse.json({
      categories
    })

  } catch (error) {
    console.error("[ADMIN] Failed to get categories:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required" },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/support/categories", "GET")
    return NextResponse.json(
      { error: "Failed to get categories" },
      { status: 500 }
    )
  }
}

// POST /api/admin/support/categories - 创建分类或创建默认分类
export async function POST(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])
    console.log("[ADMIN] Create category request from:", userId, "role:", userRole)

    const body = await request.json()
    const { createDefaults, name, description, icon, color, sort_order } = body

    // 创建默认分类
    if (createDefaults) {
      // 检查是否已存在分类
      const existingCategories = await db.execute<{
        count: string
      }>(sql`
        SELECT COUNT(*) as count FROM ticket_categories WHERE is_active = true
      `)

      const count = Number(existingCategories.rows[0].count)
      
      if (count > 0) {
        return NextResponse.json({
          success: true,
          message: "分类已存在",
          count
        })
      }

      const defaultCategories = [
        { name: 'general', description: '常见问题', icon: 'HelpCircle', color: '#3B82F6', sort_order: 1 },
        { name: 'technical', description: '技术支持', icon: 'Wrench', color: '#EF4444', sort_order: 2 },
        { name: 'billing', description: '账单问题', icon: 'CreditCard', color: '#F59E0B', sort_order: 3 },
        { name: 'feature', description: '功能请求', icon: 'Lightbulb', color: '#10B981', sort_order: 4 },
        { name: 'bug', description: '错误报告', icon: 'Bug', color: '#EF4444', sort_order: 5 },
        { name: 'account', description: '账户问题', icon: 'User', color: '#8B5CF6', sort_order: 6 }
      ]

      const results = []
      for (const category of defaultCategories) {
        try {
          const result = await db
            .insert(ticket_categories)
            .values({
              name: category.name,
              description: category.description,
              icon: category.icon,
              color: category.color,
              sort_order: category.sort_order,
            })
            .onConflictDoNothing({ target: ticket_categories.name })
            .returning()

          if (result.length > 0) {
            results.push(result[0])
          }
        } catch (error) {
          console.error(`Failed to create category ${category.name}:`, error)
        }
      }

      console.log(`[ADMIN] Created ${results.length} default categories`)

      await createAdminAction(userId, "ticket_category_create_defaults", "ticket_category", "defaults", {
        actorRole: userRole,
        created: results.length,
      })

      return NextResponse.json({
        success: true,
        message: `成功创建 ${results.length} 个默认分类`,
        categories: results
      })
    }

    // 创建单个分类
    if (!name || !description) {
      return NextResponse.json(
        { error: "分类名称和描述是必需的" },
        { status: 400 }
      )
    }

    const result = await db
      .insert(ticket_categories)
      .values({
        name,
        description,
        icon: icon || 'Tag',
        color: color || '#3B82F6',
        sort_order: sort_order || 999,
      })
      .returning()

    if (result.length === 0) {
      throw new Error("Failed to create category")
    }

    console.log(`[ADMIN] Created category: ${name}`)

    await createAdminAction(userId, "ticket_category_create", "ticket_category", result[0].id, {
      actorRole: userRole,
      name,
    })

    return NextResponse.json({
      success: true,
      message: "分类创建成功",
      category: result[0]
    })

  } catch (error) {
    console.error("[ADMIN] Failed to create category:", error)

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

    await captureApiError(error, "/api/admin/support/categories", "POST")
    return NextResponse.json(
      { error: "Failed to create category" },
      { status: 500 }
    )
  }
}