import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import {
  updateDefaultModelMapping,
  deleteDefaultModelMapping,
} from "@playkit/db"
import { ERROR_CODES } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

/**
 * PATCH /api/admin/default-models/[rerouteId]
 * 更新默认模型映射（切换模板）
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ rerouteId: string }> }
) {
  try {
    const { rerouteId } = await params
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { newTemplateName } = await request.json()

    if (!newTemplateName) {
      return NextResponse.json(
        { error: "新模板名称不能为空", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    const updated = await updateDefaultModelMapping(rerouteId, newTemplateName)

    return NextResponse.json(updated)
  } catch (error: any) {
    console.error("[API] Error updating default model mapping:", error)
    await captureApiError(error, '/api/admin/default-models/[rerouteId]', 'PATCH')
    return NextResponse.json(
      { error: error.message, code: ERROR_CODES.INTERNAL_ERROR },
      { status: 400 }
    )
  }
}

/**
 * DELETE /api/admin/default-models/[rerouteId]
 * 删除默认模型映射
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ rerouteId: string }> }
) {
  try {
    const { rerouteId } = await params
    await requirePlatformRole(["administrator", "super_admin", "creator"])

    const success = await deleteDefaultModelMapping(rerouteId)

    if (!success) {
      return NextResponse.json(
        { error: "默认模型映射不存在", code: ERROR_CODES.MODEL_NOT_FOUND },
        { status: 404 }
      )
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error("[API] Error deleting default model mapping:", error)
    await captureApiError(error, "/api/admin/default-models/[rerouteId]", "DELETE")
    return NextResponse.json(
      { error: error.message, code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
