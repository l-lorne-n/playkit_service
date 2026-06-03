import { type NextRequest, NextResponse } from "next/server"
import { getAllSDKVersions, createSDKVersion, SDK_CHANNELS, createAdminAction } from "@playkit/db"
import { requirePlatformRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

// GET: 获取所有SDK版本列表
export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const platform = searchParams.get("platform")
    const channel = searchParams.get("channel")

    const versions = await getAllSDKVersions(platform || undefined, channel || undefined)

    // 同时返回可用通道列表
    return NextResponse.json({
      versions,
      channels: SDK_CHANNELS
    })
  } catch (error) {
    console.error("[SERVER] Failed to fetch SDK versions:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Maintainer role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    await captureApiError(error, "/api/admin/sdk-versions", "GET")
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

// POST: 创建新SDK版本
export async function POST(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const body = await request.json()
    const {
      platform,
      version,
      releaseTag,
      channel,
      downloadUrl,
      changelog,
      minEngineVersion,
    } = body

    // 验证必填字段
    if (!platform || !version || !releaseTag) {
      return NextResponse.json(
        {
          error: "Platform, version and releaseTag are required",
          code: ERROR_CODES.MISSING_PARAMS,
        },
        { status: 400 }
      )
    }

    // 验证平台类型
    const validPlatforms = ["javascript", "unity", "godot", "unreal"]
    if (!validPlatforms.includes(platform)) {
      return NextResponse.json(
        {
          error: `Invalid platform. Must be one of: ${validPlatforms.join(", ")}`,
          code: ERROR_CODES.MISSING_PARAMS,
        },
        { status: 400 }
      )
    }

    const sdkVersion = await createSDKVersion({
      platform,
      version,
      releaseTag,
      channel: channel || 'stable',
      downloadUrl,
      changelog,
      minEngineVersion,
      createdBy: userId,
    })

    await createAdminAction(userId, "sdk_version_create", "sdk_version", sdkVersion.id, {
      actorRole: userRole,
      platform,
      version,
      channel: channel || 'stable',
    })

    return NextResponse.json(sdkVersion, { status: 201 })
  } catch (error) {
    console.error("[SERVER] Failed to create SDK version:", error)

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

    await captureApiError(error, "/api/admin/sdk-versions", "POST")
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
