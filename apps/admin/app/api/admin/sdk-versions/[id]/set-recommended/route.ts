import { type NextRequest, NextResponse } from "next/server"
import { setRecommendedVersion, unsetRecommendedVersion, getSDKVersionById, createAdminAction } from "@playkit/db"
import { requirePlatformRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// POST: 设置版本为推荐版本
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

    // 已弃用的版本不能设为推荐
    if (existing.status === "deprecated") {
      return NextResponse.json(
        { error: "Cannot set deprecated version as recommended", code: ERROR_CODES.SDK_VERSION_ALREADY_DEPRECATED },
        { status: 409 }
      )
    }

    const updated = await setRecommendedVersion(id, userId)

    if (!updated) {
      return NextResponse.json(
        { error: "Failed to set recommended version", code: ERROR_CODES.INTERNAL_ERROR },
        { status: 500 }
      )
    }

    await createAdminAction(userId, "sdk_version_set_recommended", "sdk_version", id, {
      actorRole: userRole,
      platform: existing.platform,
      version: existing.version,
    })

    return NextResponse.json(updated)
  } catch (error) {
    console.error("[SERVER] Failed to set recommended SDK version:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/sdk-versions/[id]/set-recommended", "POST")
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

// DELETE: 取消版本的推荐状态
export async function DELETE(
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

    const updated = await unsetRecommendedVersion(id, userId)

    if (!updated) {
      return NextResponse.json(
        { error: "Failed to unset recommended version", code: ERROR_CODES.INTERNAL_ERROR },
        { status: 500 }
      )
    }

    await createAdminAction(userId, "sdk_version_unset_recommended", "sdk_version", id, {
      actorRole: userRole,
      platform: existing.platform,
      version: existing.version,
    })

    return NextResponse.json(updated)
  } catch (error) {
    console.error("[SERVER] Failed to unset recommended SDK version:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/sdk-versions/[id]/set-recommended", "DELETE")
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
