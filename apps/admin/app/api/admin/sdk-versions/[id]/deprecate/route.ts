import { type NextRequest, NextResponse } from "next/server"
import { deprecateSDKVersion, getSDKVersionById, createAdminAction } from "@playkit/db"
import { requirePlatformRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// POST: 弃用SDK版本
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { id } = await params

    // 解析请求体获取废弃原因
    let deprecationReason: string | undefined
    try {
      const body = await request.json()
      deprecationReason = body.deprecationReason
    } catch {
      // 请求体为空时忽略
    }

    // 检查版本是否存在
    const existing = await getSDKVersionById(id)
    if (!existing) {
      return NextResponse.json(
        { error: "SDK version not found", code: ERROR_CODES.SDK_VERSION_NOT_FOUND },
        { status: 404 }
      )
    }

    // 检查是否已弃用
    if (existing.status === "deprecated") {
      return NextResponse.json(
        { error: "Version is already deprecated", code: ERROR_CODES.SDK_VERSION_ALREADY_DEPRECATED },
        { status: 409 }
      )
    }

    const deprecated = await deprecateSDKVersion(id, userId, deprecationReason)

    if (!deprecated) {
      return NextResponse.json(
        { error: "Failed to deprecate version", code: ERROR_CODES.INTERNAL_ERROR },
        { status: 500 }
      )
    }

    await createAdminAction(userId, "sdk_version_deprecate", "sdk_version", id, {
      actorRole: userRole,
      platform: existing.platform,
      version: existing.version,
      deprecationReason: deprecationReason ?? null,
    })

    return NextResponse.json(deprecated)
  } catch (error) {
    console.error("[SERVER] Failed to deprecate SDK version:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/sdk-versions/[id]/deprecate", "POST")
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
