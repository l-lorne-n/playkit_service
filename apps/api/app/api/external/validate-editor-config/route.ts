import { type NextRequest, NextResponse } from "next/server"
import { getTokenById } from "@playkit/db/operations/tokens"
import { getGameById } from "@playkit/db/operations/games"
import { canRequestDeveloperToken } from "@playkit/db/operations/game-members"
import { tokenAllows, SCOPES } from "@playkit/auth/scopes"
import { captureApiError } from "@playkit/common/sentry"

/**
 * GET /api/external/validate-editor-config
 * 验证编辑器配置和权限
 *
 * Query Parameters:
 *   - gameId: 游戏ID
 *
 * Headers:
 *   - Authorization: Bearer {developerToken} (可选)
 *
 * 用途: Unity/Unreal 编辑器启动时验证配置和权限
 */
export async function GET(request: NextRequest) {
  try {
    // 获取 gameId 参数
    const { searchParams } = new URL(request.url)
    const rawGameId = searchParams.get('gameId')

    if (!rawGameId) {
      return NextResponse.json(
        {
          success: false,
          error: "gameId parameter is required"
        },
        {
          status: 400,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          }
        }
      )
    }

    // 清理 gameId - 移除前后空格
    const gameId = rawGameId.trim()

    // 验证 UUID 格式
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (!uuidRegex.test(gameId)) {
      console.error('[validate-editor-config] Invalid UUID format:', gameId)
      return NextResponse.json(
        {
          success: false,
          error: "Invalid gameId format. Must be a valid UUID."
        },
        {
          status: 400,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          }
        }
      )
    }

    // 获取游戏信息
    const game = await getGameById(gameId)

    if (!game) {
      return NextResponse.json(
        {
          success: false,
          error: "Game not found"
        },
        { status: 404 }
      )
    }

    // 检查游戏是否被删除
    if (game.deleted_at) {
      return NextResponse.json(
        {
          success: false,
          error: "Game has been deleted"
        },
        { status: 404 }
      )
    }

    // 基础游戏信息（未授权也可访问）
    const baseGameInfo = {
      id: game.id,
      name: game.name,
      description: game.description || null,
    }

    // 尝试验证 developerToken
    const authHeader = request.headers.get("authorization")

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      // 没有提供 token，返回基础信息
      return NextResponse.json(
        {
          success: true,
          tokenValid: false,
          tokenError: "No developer token provided",
          game: baseGameInfo
        },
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

    const tokenId = authHeader.substring(7) // 移除 'Bearer ' 前缀
    const token = await getTokenById(tokenId)

    if (!token) {
      // Token 不存在或已失效
      return NextResponse.json(
        {
          success: true,
          tokenValid: false,
          tokenError: "Invalid or expired developer token",
          game: baseGameInfo
        },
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

    // 检查 token 能力(developer:full 含 game:read;player 密钥没有)
    if (!tokenAllows(token, SCOPES.GAME_READ)) {
      return NextResponse.json(
        {
          success: true,
          tokenValid: false,
          tokenError: "Token is not a developer token",
          game: baseGameInfo
        },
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

    // 检查 token 的 game_id 是否匹配
    // game_id 为 null 表示通用 token，可以访问任何游戏
    if (token.game_id !== null && token.game_id !== gameId) {
      return NextResponse.json(
        {
          success: true,
          tokenValid: false,
          tokenError: "Token is not authorized for this game",
          game: baseGameInfo
        },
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

    // 游戏绑定密钥（game_id 已匹配）在授权阶段就完成了归属校验，直接放行。
    // 旧全局密钥需要确认用户对该游戏有开发权限：个人拥有，或 game_members
    // 协作关系（覆盖组织名下游戏——owner_id 是 org_xxx，不能拿 user_uuid 直比）。
    const hasDevAccess = token.game_id !== null
      || token.user_uuid === game.owner_id
      || await canRequestDeveloperToken(token.user_uuid, gameId)
    if (!hasDevAccess) {
      return NextResponse.json(
        {
          success: true,
          tokenValid: false,
          tokenError: "Token does not have developer access to this game",
          game: baseGameInfo
        },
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

    // Token 验证成功，更新最后使用时间
    // 注意：这个操作是异步的，不等待结果
    updateTokenLastUsed(tokenId).catch(err => {
      console.error('Failed to update token last_used_at:', err)
    })

    // 返回完整的游戏配置信息
    const fullGameInfo = {
      id: game.id,
      name: game.name,
      description: game.description || null,
      is_suspended: game.is_suspended,
      is_hosted: game.is_hosted,
      enable_steam_auth: game.enable_steam_auth || false,
      steam_app_id: game.steam_app_id || null,
      created_at: game.created_at,
      updated_at: game.updated_at,
    }

    const tokenInfo = {
      id: token.id,
      name: token.name || null,
      created_at: token.created_at,
    }

    return NextResponse.json(
      {
        success: true,
        tokenValid: true,
        game: fullGameInfo,
        token: tokenInfo
      },
      {
        status: 200,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        }
      }
    )

  } catch (error) {
    console.error("Error in validate-editor-config:", error)
    await captureApiError(error, "/api/external/validate-editor-config", "GET")
    return NextResponse.json(
      {
        success: false,
        error: "Internal server error",
        details: error instanceof Error ? error.message : "Unknown error"
      },
      {
        status: 500,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        }
      }
    )
  }
}

/**
 * OPTIONS /api/external/validate-editor-config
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

/**
 * 更新 token 的最后使用时间
 */
async function updateTokenLastUsed(tokenId: string): Promise<void> {
  const { db } = await import("@playkit/db")
  const { tokens } = await import("@playkit/db/schema")
  const { eq, sql } = await import("@playkit/db/orm")

  await db
    .update(tokens)
    .set({ last_used_at: sql`CURRENT_TIMESTAMP` })
    .where(eq(tokens.id, tokenId))
}
