import { NextRequest, NextResponse } from "next/server"
import { getTokenById, getTokenOwnerId } from "@playkit/db/operations/tokens"
import { getGame } from "@/lib/database"
import { canRequestDeveloperToken } from "@playkit/db/operations/game-members"
import { tokenAllows, SCOPES } from "@playkit/auth/scopes"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"

/**
 * GET /api/external/steam-config/{gameId}
 * 获取游戏的 Steam 配置
 *
 * Headers:
 *   - Authorization: Bearer {developerToken} (必需)
 *
 * 用途: Unity/Unreal 编辑器获取 Steam 配置
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ gameId: string }> }
) {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  }

  try {
    const { gameId } = await context.params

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

    const tokenId = authHeader.substring(7)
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

    // 需要 game:edit 能力(developer:full;player 密钥没有)
    if (!tokenAllows(token, SCOPES.GAME_EDIT)) {
      return NextResponse.json(
        {
          success: false,
          error: "Token is not authorized to read Steam config"
        },
        { status: 403, headers: corsHeaders }
      )
    }

    // 获取游戏信息
    const game = await getGame(gameId)

    if (!game) {
      return NextResponse.json(
        {
          success: false,
          error: "Game not found"
        },
        { status: 404, headers: corsHeaders }
      )
    }

    // 验证调用者拥有/协作该游戏：owner_id 等值(覆盖 org / 游戏绑定密钥,用
    // 规范的 getTokenOwnerId)或 game_members 协作关系(修 org 协作者被误拒)。
    const ownsGame =
      game.owner_id === getTokenOwnerId(token) ||
      (await canRequestDeveloperToken(token.user_uuid, gameId))
    if (!ownsGame) {
      return NextResponse.json(
        {
          success: false,
          error: "Access denied"
        },
        { status: 403, headers: corsHeaders }
      )
    }

    // 返回 Steam 配置
    return NextResponse.json(
      {
        success: true,
        steamConfig: {
          enabled: game.enable_steam_auth || false,
          releaseAppId: game.steam_app_id || null,
          hasApiKey: !!game.steam_web_api_key,
        }
      },
      { status: 200, headers: corsHeaders }
    )

  } catch (error) {
    console.error("[steam-config] Error:", error)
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
 * OPTIONS /api/external/steam-config/{gameId}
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
