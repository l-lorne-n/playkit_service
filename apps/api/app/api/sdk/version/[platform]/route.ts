import { NextRequest, NextResponse } from 'next/server'
import { captureApiError } from "@playkit/common/sentry"

/**
 * Legacy SDK version endpoint - deprecated
 *
 * This endpoint is kept for backward compatibility with old SDK versions.
 * It always returns v2.1.0 to prompt users to update their SDK.
 *
 * New SDKs should use /api/sdk/versions/[platform] instead.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ platform: string }> }
) {
  try {
    const { platform } = await params

    // 验证平台
    const validPlatforms = ["javascript", "unity", "godot", "unreal"]
    if (!validPlatforms.includes(platform)) {
      return NextResponse.json(
        { error: 'Invalid platform' },
        { status: 400 }
      )
    }

    // 固定返回 v2.1.0，提示旧 SDK 用户更新
    return NextResponse.json({
      version: '2.1.0',
      channel: 'stable',
      downloadUrl: `https://playkit.ai/dashboard`,
      changelog: 'We added new features and safer mechanics to protect you and your players. But this will introduce breaking changes.\n\n我们添加了新功能和更安全的机制来保护您和您的玩家。但这将引入破坏性变更。',
      source: 'legacy',
      deprecated: true,
      message: 'This API endpoint is deprecated. Please update your SDK to use the new version API.',
    }, {
      headers: {
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
    })

  } catch (error) {
    console.error('获取SDK版本失败:', error)
    await captureApiError(error, "/api/sdk/version/[platform]", "GET")
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
