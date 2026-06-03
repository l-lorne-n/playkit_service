import { type NextRequest, NextResponse } from "next/server"
import { publishSDKVersion, getSDKVersionById, createAdminAction } from "@playkit/db"
import { requirePlatformRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// POST: 发布SDK版本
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

    // 检查是否已发布
    if (existing.status === "published") {
      return NextResponse.json(
        { error: "Version is already published", code: ERROR_CODES.SDK_VERSION_ALREADY_PUBLISHED },
        { status: 409 }
      )
    }

    const published = await publishSDKVersion(id, userId)

    if (!published) {
      return NextResponse.json(
        { error: "Failed to publish version", code: ERROR_CODES.INTERNAL_ERROR },
        { status: 500 }
      )
    }

    await createAdminAction(userId, "sdk_version_publish", "sdk_version", id, {
      actorRole: userRole,
      platform: existing.platform,
      version: existing.version,
    })

    return NextResponse.json(published)
  } catch (error) {
    console.error("[SERVER] Failed to publish SDK version:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/sdk-versions/[id]/publish", "POST")
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
