import { type NextRequest, NextResponse } from "next/server"
import { getTokenById } from "@playkit/db/operations/tokens"
import { getGames } from "@playkit/db/operations/games"
import { captureApiError } from "@playkit/common/sentry"

/**
 * GET /api/external/developer-games
 * 获取开发者拥有的所有游戏列表
 *
 * Headers:
 *   - Authorization: Bearer {developerToken} (必需)
 *
 * 用途: Unity/Unreal 编辑器获取开发者的游戏列表用于下拉选择
 */
export async function GET(request: NextRequest) {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  }

  try {
    // 验证 Authorization header
    const authHeader = request.headers.get("authorization")

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return NextResponse.json(
        {
          success: false,
          error: "Authorization header with Bearer token is required"
        },
        { status: 401, headers: corsHeaders }
      )
    }

    const tokenId = authHeader.substring(7) // 移除 'Bearer ' 前缀
    const token = await getTokenById(tokenId)

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid or expired developer token"
        },
        { status: 401, headers: corsHeaders }
      )
    }

    // 检查 token 类型必须是 developer
    if (token.token_type !== 'developer') {
      return NextResponse.json(
        {
          success: false,
          error: "Token is not a developer token"
        },
        { status: 403, headers: corsHeaders }
      )
    }

    // 获取该开发者拥有的所有游戏
    const games = await getGames(token.user_uuid)

    // 返回游戏列表 (map channel_type to channel for SDK compatibility)
    const gamesList = games.map(game => ({
      id: game.id,
      name: game.name,
      description: game.description || null,
      is_suspended: game.is_suspended || false,
      channel: game.channel_type || 'standalone', // Unity SDK expects 'channel'
    }))

    return NextResponse.json(
      {
        success: true,
        games: gamesList
      },
      { status: 200, headers: corsHeaders }
    )

  } catch (error) {
    console.error("[developer-games] Error:", error)
    await captureApiError(error, "/api/external/developer-games", "GET")
    return NextResponse.json(
      {
        success: false,
        error: "Internal server error",
        details: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 500, headers: corsHeaders }
    )
  }
}

/**
 * OPTIONS /api/external/developer-games
 * CORS 预检请求
 */
export async function OPTIONS(request: NextRequest) {
  return NextResponse.json(
    {},
    {
      status: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      }
    }
  )
}
