import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import { restoreProviderGroup } from "@playkit/db"
import { db } from "@playkit/db"
import { eq } from "@playkit/db/orm"
import { model_provider_groups } from "@playkit/db/schema"

type RouteContext = {
  params: Promise<{ groupId: string }>
}

/**
 * POST /api/admin/model-groups/[groupId]/restore
 * Restore a soft-deleted provider group
 */
export async function POST(request: NextRequest, context: RouteContext) {
  try {
    await requireRole(["administrator", "super_admin", "creator"])

    const { groupId } = await context.params

    // Check if group exists (including deleted)
    const existingGroup = await db
      .select({
        id: model_provider_groups.id,
        model_name: model_provider_groups.model_name,
        deleted_at: model_provider_groups.deleted_at,
      })
      .from(model_provider_groups)
      .where(eq(model_provider_groups.id, groupId))
      .limit(1)

    if (existingGroup.length === 0) {
      return NextResponse.json(
        { error: "Group not found", code: ERROR_CODES.GROUP_NOT_FOUND },
        { status: 404 }
      )
    }

    if (!existingGroup[0].deleted_at) {
      return NextResponse.json(
        { error: "Group is not deactivated", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    const restoredGroup = await restoreProviderGroup(groupId)

    return NextResponse.json(restoredGroup)
  } catch (error) {
    console.error("[ADMIN] Failed to restore model group:", error)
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
