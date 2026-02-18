import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { togglePlatformModelTemplateStatus } from "@playkit/db"
import { ERROR_CODES } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ templateId: string }> }) {
  try {
    const { userId, userRole } = await requireRole(["maintainer", "administrator", "super_admin","creator"])

    const { templateId } = await params
    const { is_active } = await request.json()

    if (!templateId) {
      return NextResponse.json(
        { error: "Template ID is required", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    if (typeof is_active !== "boolean") {
      return NextResponse.json(
        { error: "is_active must be a boolean", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    console.log(`[SERVER] Admin toggling template status ${templateId} to ${is_active} - user: ${userId}, role: ${userRole}`)

    const result = await togglePlatformModelTemplateStatus(templateId, is_active, userId)

    return NextResponse.json({
      success: true,
      ...result,
      message: `模板已${is_active ? "启用" : "禁用"}，${is_active ? "新游戏将自动获得此端点" : "新游戏将不再自动获得此端点"}`
    })
  } catch (error) {
    console.error("[SERVER] Failed to toggle template status:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    if (error instanceof Error && error.message === "Template not found") {
      return NextResponse.json(
        { error: "Template not found", code: ERROR_CODES.MISSING_PARAMS },
        { status: 404 }
      )
    }
    await captureApiError(error, "/api/admin/platform-models/[templateId]/toggle-status", "PATCH")
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}