import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import {
  getDefaultModelMappings,
  createDefaultModelMapping,
} from "@playkit/db"
import { ERROR_CODES } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

/**
 * GET /api/admin/default-models
 * 获取所有默认模型映射（SDK虚拟名称）
 */
export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const modelType = searchParams.get("type") as 'text' | 'image' | 'transcription' | null

    const mappings = await getDefaultModelMappings(modelType || undefined)

    return NextResponse.json(mappings)
  } catch (error: any) {
    console.error("[API] Error fetching default models:", error)
    if (error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Unauthorized", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/default-models", "GET")
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

/**
 * POST /api/admin/default-models
 * 创建默认模型映射
 */
export async function POST(request: NextRequest) {
  try {
    const { userId } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { virtualName, templateName, reason } = await request.json()

    if (!virtualName || !templateName) {
      return NextResponse.json(
        { error: "虚拟名称和模板名称不能为空", code: ERROR_CODES.MISSING_PARAMS },
        { status: 400 }
      )
    }

    const mapping = await createDefaultModelMapping(
      virtualName,
      templateName,
      userId,
      reason
    )

    return NextResponse.json(mapping, { status: 201 })
  } catch (error: any) {
    console.error("[API] Error creating default model mapping:", error)
    if (error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Unauthorized", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    return NextResponse.json(
      { error: error.message, code: ERROR_CODES.INTERNAL_ERROR },
      { status: 400 }
    )
  }
}
