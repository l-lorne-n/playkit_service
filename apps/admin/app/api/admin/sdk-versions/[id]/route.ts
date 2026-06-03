import { type NextRequest, NextResponse } from "next/server"
import { getSDKVersionById, updateSDKVersion, deleteSDKVersion, createAdminAction } from "@playkit/db"
import { requirePlatformRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// GET: 获取单个版本详情
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { id } = await params
    const version = await getSDKVersionById(id)

    if (!version) {
      return NextResponse.json(
        { error: "SDK version not found", code: ERROR_CODES.SDK_VERSION_NOT_FOUND },
        { status: 404 }
      )
    }

    return NextResponse.json(version)
  } catch (error) {
    console.error("[SERVER] Failed to fetch SDK version:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/sdk-versions/[id]", "GET")
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

// PUT: 更新版本信息
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { id } = await params
    const body = await request.json()
    const {
      version,
      releaseTag,
      channel,
      downloadUrl,
      changelog,
      minEngineVersion,
    } = body

    const updated = await updateSDKVersion(
      id,
      {
        version,
        releaseTag,
        channel,
        downloadUrl,
        changelog,
        minEngineVersion,
      },
      userId
    )

    if (!updated) {
      return NextResponse.json(
        { error: "SDK version not found", code: ERROR_CODES.SDK_VERSION_NOT_FOUND },
        { status: 404 }
      )
    }

    await createAdminAction(userId, "sdk_version_update", "sdk_version", id, {
      actorRole: userRole,
    })

    return NextResponse.json(updated)
  } catch (error) {
    console.error("[SERVER] Failed to update SDK version:", error)

    // 处理唯一约束冲突
    if (error instanceof Error && error.message.includes("unique_platform_version")) {
      return NextResponse.json(
        { error: "Version already exists for this platform", code: ERROR_CODES.SDK_VERSION_CONFLICT },
        { status: 409 }
      )
    }

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/sdk-versions/[id]", "PUT")
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

// DELETE: 删除版本（仅administrator+）
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { id } = await params
    const success = await deleteSDKVersion(id, userId)

    if (!success) {
      return NextResponse.json(
        { error: "SDK version not found", code: ERROR_CODES.SDK_VERSION_NOT_FOUND },
        { status: 404 }
      )
    }

    await createAdminAction(userId, "sdk_version_delete", "sdk_version", id, {
      actorRole: userRole,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[SERVER] Failed to delete SDK version:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/sdk-versions/[id]", "DELETE")
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
