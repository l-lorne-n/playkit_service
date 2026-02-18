import { type NextRequest, NextResponse } from "next/server"
import {
  getPublishedVersionsByPlatform,
  getLatestVersionByChannel,
  getAllChannelLatestVersions,
  DEFAULT_CHANNEL,
  SDK_CHANNELS,
} from "@/lib/database"
import { captureApiError } from "@playkit/common/sentry"

// GET: 获取平台的已发布版本列表（开发者用）
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ platform: string }> }
) {
  try {
    const { platform } = await params
    const { searchParams } = new URL(request.url)
    const channel = searchParams.get("channel")
    const latest = searchParams.get("latest") === "true"

    // 验证平台
    const validPlatforms = ["javascript", "unity", "godot", "unreal"]
    if (!validPlatforms.includes(platform)) {
      return NextResponse.json(
        { error: "Invalid platform" },
        { status: 400 }
      )
    }

    // 如果只需要最新版本
    if (latest) {
      const latestVersion = await getLatestVersionByChannel(
        platform,
        channel || DEFAULT_CHANNEL
      )

      if (latestVersion) {
        return NextResponse.json({
          version: latestVersion.version,
          channel: latestVersion.channel,
          releaseTag: latestVersion.release_tag,
          downloadUrl: latestVersion.download_url,
          changelog: latestVersion.changelog,
          minEngineVersion: latestVersion.min_engine_version,
          publishedAt: latestVersion.published_at,
        })
      }

      return NextResponse.json(
        { error: "No published version found" },
        { status: 404 }
      )
    }

    // 获取所有通道的最新版本
    const channelLatest = await getAllChannelLatestVersions(platform)

    // 获取版本列表
    const versions = await getPublishedVersionsByPlatform(platform, channel || undefined)

    // 格式化返回数据
    const formattedVersions = versions.map(v => ({
      id: v.id,
      version: v.version,
      channel: v.channel,
      releaseTag: v.release_tag,
      downloadUrl: v.download_url,
      changelog: v.changelog,
      minEngineVersion: v.min_engine_version,
      publishedAt: v.published_at,
      status: v.status,
      deprecationReason: v.deprecation_reason,
    }))

    // 格式化通道最新版本
    const formattedChannelLatest: Record<string, { version: string; publishedAt: string | null }> = {}
    for (const [ch, ver] of Object.entries(channelLatest)) {
      formattedChannelLatest[ch] = {
        version: ver.version,
        publishedAt: ver.published_at,
      }
    }

    return NextResponse.json({
      platform,
      channels: SDK_CHANNELS,
      channelLatest: formattedChannelLatest,
      versions: formattedVersions,
    }, {
      headers: {
        // 缓存5分钟
        "Cache-Control": "public, max-age=300, s-maxage=300",
      },
    })
  } catch (error) {
    console.error("[SERVER] Failed to fetch SDK versions:", error)
    await captureApiError(error, "/api/sdk/versions/[platform]", "GET")
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
