import { NextRequest, NextResponse } from "next/server"
import { getTokenById, getTokenOwnerId } from "@playkit/db/operations/tokens"
import { getGame } from "@/lib/database"
import { getIapProducts } from "@playkit/db/operations/iap-products"
import { canRequestDeveloperToken } from "@playkit/db/operations/game-members"
import { tokenAllows, SCOPES } from "@playkit/auth/scopes"
import { ERROR_CODES } from "@playkit/common/errors"

/**
 * GET /api/external/games/{gameId}/products
 * Get IAP products for a game (for SDK/runtime use)
 *
 * Headers:
 *   - Authorization: Bearer {token} (developer token for editor, player token for runtime)
 *
 * Query params:
 *   - activeOnly: boolean (optional, default: true) - only return active products
 *
 * Purpose: Unity/Unreal SDK获取游戏的IAP商品列表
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
          error: "Invalid or expired token"
        },
        { status: 401, headers: corsHeaders }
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

    // 访问控制(不读 token_type):绑定本游戏的密钥(运行时玩家 + 绑定的编辑器
    // 密钥),或具备 iap:read 且拥有/协作该游戏的密钥(全局 / analytics 密钥)。
    const boundToGame = token.game_id === gameId
    const ownerWithScope =
      tokenAllows(token, SCOPES.IAP_READ) &&
      (game.owner_id === getTokenOwnerId(token) ||
        (await canRequestDeveloperToken(token.user_uuid, gameId)))
    if (!boundToGame && !ownerWithScope) {
      return NextResponse.json(
        {
          success: false,
          error: "Access denied"
        },
        { status: 403, headers: corsHeaders }
      )
    }

    // Get query params
    const searchParams = request.nextUrl.searchParams
    const activeOnly = searchParams.get('activeOnly') !== 'false' // default true

    // 获取产品列表
    const products = await getIapProducts(gameId, { activeOnly, limit: 100, offset: 0 })

    // 返回产品列表
    return NextResponse.json(
      {
        success: true,
        products: products.map(p => ({
          sku: p.sku,
          name: p.name,
          description: p.description || "",
          price_cents: Math.round((p.price_usd || 0) * 100), // Convert USD to cents
          currency: "USD",
        }))
      },
      { status: 200, headers: corsHeaders }
    )

  } catch (error) {
    console.error("[external/games/products] Error:", error)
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
 * OPTIONS /api/external/games/{gameId}/products
 * CORS preflight request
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
