import { NextRequest, NextResponse } from "next/server"
import { getTokenById } from "@playkit/db/operations/tokens"
import { getGame } from "@/lib/database"
import { getIapProducts } from "@playkit/db/operations/iap-products"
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

    // 允许 developer token 或 player token
    if (token.token_type !== 'developer' && token.token_type !== 'player') {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid token type"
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

    // 对于 developer token，验证开发者是否拥有该游戏
    if (token.token_type === 'developer') {
      if (game.owner_id !== token.owner_id && game.owner_id !== token.user_uuid) {
        return NextResponse.json(
          {
            success: false,
            error: "Access denied"
          },
          { status: 403, headers: corsHeaders }
        )
      }
    }

    // 对于 player token，验证玩家是否属于该游戏
    if (token.token_type === 'player') {
      if (token.game_id !== gameId) {
        return NextResponse.json(
          {
            success: false,
            error: "Token is not for this game"
          },
          { status: 403, headers: corsHeaders }
        )
      }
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
