import { NextRequest, NextResponse } from "next/server"
import { getTokenById } from "@playkit/db"
import { getGameById } from "@playkit/db"
import { getIapProducts } from "@playkit/db"
import { getGameCurrencyConfig } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

/**
 * GET /api/playerPortal/game-products
 *
 * Get game info and IAP products for a player token.
 * Used by Player Portal recharge page to show "Developer Recommended" options.
 *
 * Returns:
 * - game: { id, name, channel_type }
 * - products: active IAP products for the game
 * - currencyConfig: { usd_to_display_rate }
 */
export async function GET(request: NextRequest) {
  try {
    // Extract player token from Authorization header
    const authHeader = request.headers.get("authorization")
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED },
        { status: 401 }
      )
    }

    const tokenId = authHeader.substring(7) // Remove "Bearer "

    // Validate token
    const token = await getTokenById(tokenId)
    if (!token) {
      return NextResponse.json(
        { error: "Invalid or expired token", code: ERROR_CODES.INVALID_TOKEN },
        { status: 401 }
      )
    }

    // Check if token has a game_id
    if (!token.game_id) {
      // Global player token - no game context
      return NextResponse.json({
        game: null,
        products: [],
        currencyConfig: null,
        message: "No game context available for this token"
      })
    }

    // Get game info
    const game = await getGameById(token.game_id)
    if (!game) {
      return NextResponse.json({
        game: null,
        products: [],
        currencyConfig: null,
        message: "Game not found"
      })
    }

    // Check if game is standalone (standalone games don't typically use IAP products)
    const isStandalone = !game.channel_type || game.channel_type === 'standalone'

    // Get active IAP products for the game
    const products = await getIapProducts(token.game_id, { activeOnly: true })

    // Get currency config for display conversion
    const currencyConfig = await getGameCurrencyConfig(token.game_id)

    return NextResponse.json({
      game: {
        id: game.id,
        name: game.name,
        channel_type: game.channel_type || 'standalone',
        icon_url: game.icon_url || null
      },
      products: products.map(p => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        description: p.description,
        price_usd: p.price_usd,
        credits_amount: p.credits_amount,
        display_amount: p.display_amount,
        sort_order: p.sort_order
      })),
      currencyConfig: currencyConfig ? {
        usd_to_display_rate: currencyConfig.usd_to_display_rate
      } : null,
      isStandalone
    })
  } catch (error) {
    console.error("Error fetching game products:", error)
    await captureApiError(error, "/api/playerPortal/game-products", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
