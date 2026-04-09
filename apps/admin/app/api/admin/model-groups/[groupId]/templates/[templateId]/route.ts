import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import {
  getProviderGroupById,
  assignTemplateToGroup,
  removeTemplateFromGroup,
  updateTemplateWeight,
} from "@playkit/db"
import { db } from "@playkit/db"
import { sql, eq, and, isNull } from "@playkit/db/orm"
import { platform_model_templates } from "@playkit/db/schema"

type RouteContext = {
  params: Promise<{ groupId: string; templateId: string }>
}

/**
 * PUT /api/admin/model-groups/[groupId]/templates/[templateId]
 * Associate a template to a group or update its weight
 *
 * Body:
 * - weight: number (0-100) - required
 */
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    await requireRole(["maintainer", "administrator", "super_admin", "creator"])

    const { groupId, templateId } = await context.params

    // Verify group exists
    const group = await getProviderGroupById(groupId)
    if (!group) {
      return NextResponse.json(
        { error: "Group not found", code: ERROR_CODES.GROUP_NOT_FOUND },
        { status: 404 }
      )
    }

    // Verify template exists
    const templateResult = await db
      .select({
        id: platform_model_templates.id,
        model_type: platform_model_templates.model_type,
        group_id: platform_model_templates.group_id,
      })
      .from(platform_model_templates)
      .where(
        and(
          eq(platform_model_templates.id, templateId),
          isNull(platform_model_templates.deleted_at)
        )
      )
      .limit(1)

    if (templateResult.length === 0) {
      return NextResponse.json(
        { error: "Template not found", code: ERROR_CODES.TEMPLATE_NOT_FOUND },
        { status: 404 }
      )
    }

    const template = templateResult[0]

    // Verify model_type matches if template is not already in this group
    if (template.group_id !== groupId && template.model_type !== group.model_type) {
      return NextResponse.json(
        {
          error: `Template model_type (${template.model_type}) does not match group model_type (${group.model_type})`,
          code: ERROR_CODES.MISSING_PARAMS,
        },
        { status: 400 }
      )
    }

    const body = await request.json()
    const { weight } = body

    // Validate weight
    if (weight === undefined || typeof weight !== "number" || weight < 0 || weight > 100) {
      return NextResponse.json(
        { error: "Weight must be a number between 0 and 100", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    // If template is already in this group, just update weight
    if (template.group_id === groupId) {
      await updateTemplateWeight(templateId, weight)
    } else {
      // Otherwise assign to group with weight
      await assignTemplateToGroup(templateId, groupId, weight)
    }

    return NextResponse.json({ success: true, templateId, groupId, weight })
  } catch (error) {
    console.error("[ADMIN] Failed to associate template to group:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/admin/model-groups/[groupId]/templates/[templateId]
 * Remove a template from a group (set group_id to NULL, reset weight to 100)
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    await requireRole(["maintainer", "administrator", "super_admin", "creator"])

    const { groupId, templateId } = await context.params

    // Verify group exists
    const group = await getProviderGroupById(groupId)
    if (!group) {
      return NextResponse.json(
        { error: "Group not found", code: ERROR_CODES.GROUP_NOT_FOUND },
        { status: 404 }
      )
    }

    // Verify template exists and is in this group
    const templateResult = await db
      .select({
        id: platform_model_templates.id,
        group_id: platform_model_templates.group_id,
      })
      .from(platform_model_templates)
      .where(
        and(
          eq(platform_model_templates.id, templateId),
          isNull(platform_model_templates.deleted_at)
        )
      )
      .limit(1)

    if (templateResult.length === 0) {
      return NextResponse.json(
        { error: "Template not found", code: ERROR_CODES.TEMPLATE_NOT_FOUND },
        { status: 404 }
      )
    }

    if (templateResult[0].group_id !== groupId) {
      return NextResponse.json(
        { error: "Template is not in this group", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    await removeTemplateFromGroup(templateId)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[ADMIN] Failed to remove template from group:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
