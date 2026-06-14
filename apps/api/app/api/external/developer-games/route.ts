import { type NextRequest, NextResponse } from "next/server"
import { getTokenById } from "@playkit/db/operations/tokens"
import { getGameById } from "@playkit/db/operations/games"
import { getDeveloperAccessibleGames } from "@playkit/db/operations/game-members"
import { tokenAllows, SCOPES } from "@playkit/auth/scopes"
import { captureApiError } from "@playkit/common/sentry"

/**
 * GET /api/external/developer-games
 * 获取该开发者密钥可访问的游戏列表
 *
 * Headers:
 *   - Authorization: Bearer {developerToken} (必需)
 *
 * 用途: Unity/Unreal 编辑器获取游戏列表用于下拉选择
 *
 * - 游戏绑定密钥（token.game_id 非空，OAuth 授权时选定）→ 只返回该游戏。
 * - 旧的全局密钥（game_id 为空）→ 返回用户拥有或协作的全部游戏
 *   （含组织名下的游戏，按 game_members 协作关系）。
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

    // 需要 game:read 能力(developer:full / analytics:read 含此 scope;player 密钥没有)
    if (!tokenAllows(token, SCOPES.GAME_READ)) {
      return NextResponse.json(
        {
          success: false,
          error: "Token is not authorized to list games"
        },
        { status: 403, headers: corsHeaders }
      )
    }

    let games
    if (token.game_id) {
      // 游戏绑定密钥：列表即它绑定的那一个游戏（org 游戏同样适用——
      // 按 id 直查，不依赖 owner 是否为本人）。
      const game = await getGameById(token.game_id)
      games = game ? [game] : []
    } else {
      // 旧全局密钥：个人拥有 + 协作（含组织）游戏。
      games = await getDeveloperAccessibleGames(token.user_uuid)
    }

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
