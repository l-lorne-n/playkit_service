import { type NextRequest, NextResponse } from "next/server"
import { republishSDKVersion, getSDKVersionById, createAdminAction } from "@playkit/db"
import { requirePlatformRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// POST: 重新发布已弃用的SDK版本
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { id } = await params

    // 检查版本是否存在
    const existing = await getSDKVersionById(id)
    if (!existing) {
      return NextResponse.json(
        { error: "SDK version not found", code: ERROR_CODES.SDK_VERSION_NOT_FOUND },
        { status: 404 }
      )
    }

    // 检查是否已弃用（只有弃用的版本才能重新发布）
    if (existing.status !== "deprecated") {
      return NextResponse.json(
        { error: "Only deprecated versions can be republished", code: ERROR_CODES.SDK_VERSION_NOT_DEPRECATED },
        { status: 409 }
      )
    }

    const republished = await republishSDKVersion(id, userId)

    if (!republished) {
      return NextResponse.json(
        { error: "Failed to republish version", code: ERROR_CODES.INTERNAL_ERROR },
        { status: 500 }
      )
    }

    await createAdminAction(userId, "sdk_version_republish", "sdk_version", id, {
      actorRole: userRole,
      platform: existing.platform,
      version: existing.version,
    })

    return NextResponse.json(republished)
  } catch (error) {
    console.error("[SERVER] Failed to republish SDK version:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    if (error instanceof Error && error.message === "SDK_VERSION_NOT_DEPRECATED") {
      return NextResponse.json(
        { error: "Only deprecated versions can be republished", code: ERROR_CODES.SDK_VERSION_NOT_DEPRECATED },
        { status: 409 }
      )
    }
    await captureApiError(error, "/api/admin/sdk-versions/[id]/republish", "POST")
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
