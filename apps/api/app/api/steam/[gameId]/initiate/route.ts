/**
 * Steam Microtransaction - Initiate Purchase
 *
 * POST /api/steam/[gameId]/initiate
 *
 * Initiates a Steam in-app purchase.
 * - Developer tokens use Sandbox API (testing)
 * - Player tokens use Production API (real purchases)
 */

import { NextRequest, NextResponse } from "next/server"
import { verifyBearerToken, verifyGameAccess } from "@/lib/auth/token-middleware"
import { getGameById, getGameSteamConfig } from "@playkit/db"
import { getIapProductBySku, getIapProducts } from "@playkit/db"
import { createSteamTransaction } from "@playkit/db"
import { createSteamClient, generateSteamOrderId, SteamTxnItem } from "@/lib/steam/microtxn"
import { captureApiError } from "@playkit/common/sentry"
import { tokenKind } from "@playkit/auth/scopes"

interface InitiateRequest {
  steamId: string            // Player's Steam64 ID
  sku?: string               // Single product SKU
  items?: Array<{            // Multiple items (alternative)
    sku: string
    qty?: number
  }>
  currency?: string          // Currency code (default: USD)
  language?: string          // Display language (default: en)
  sandbox?: boolean          // Force sandbox/production; defaults by key kind
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ gameId: string }> }
) {
  try {
    // 1. Verify token
    const authResult = await verifyBearerToken(request)
    if (!authResult.success) {
      return NextResponse.json(
        { error: authResult.error, code: authResult.errorCode },
        { status: 401 }
      )
    }

    const { gameId } = await context.params
    const token = authResult.token

    // 2. Verify game access. Real-money path: require a token bound to THIS
    // game — reject global/JWT credentials so a global key can't drive a charge
    // against an arbitrary game's owner.
    const gameAccess = verifyGameAccess(token, gameId)
    if (!gameAccess.allowed) {
      return NextResponse.json(
        { error: gameAccess.error },
        { status: 403 }
      )
    }
    if (token?.type === 'jwt' || token.game_id == null || token.game_id !== gameId) {
      return NextResponse.json(
        { error: "Steam purchases require a game-bound token" },
        { status: 403 }
      )
    }

    // 3. Get game and verify it's a Steam channel
    const game = await getGameById(gameId)
    if (!game) {
      return NextResponse.json(
        { error: "Game not found" },
        { status: 404 }
      )
    }

    const isSteamChannel = game.channel_type?.startsWith('steam_')
    if (!isSteamChannel) {
      return NextResponse.json(
        { error: "Steam purchases are only available for Steam channels" },
        { status: 400 }
      )
    }

    // 4. Get Steam config
    const steamConfig = await getGameSteamConfig(gameId)
    if (!steamConfig?.steamAppId || !steamConfig?.steamWebApiKey) {
      return NextResponse.json(
        { error: "Steam is not configured for this game. Please configure Steam App ID and Web API Key in Dashboard." },
        { status: 400 }
      )
    }

    // 5. Parse request body
    const body: InitiateRequest = await request.json()

    if (!body.steamId) {
      return NextResponse.json(
        { error: "steamId is required" },
        { status: 400 }
      )
    }

    // 6. Resolve items to purchase
    let itemsToProcess: Array<{ sku: string; qty: number }> = []

    if (body.sku) {
      itemsToProcess = [{ sku: body.sku, qty: 1 }]
    } else if (body.items && body.items.length > 0) {
      itemsToProcess = body.items.map(item => ({
        sku: item.sku,
        qty: item.qty || 1
      }))
    } else {
      // No specific items - get all active products and let user choose in overlay
      // For now, require explicit selection
      return NextResponse.json(
        { error: "sku or items is required" },
        { status: 400 }
      )
    }

    // 7. Lookup IAP products and build Steam items
    const steamItems: SteamTxnItem[] = []
    let totalCents = 0

    for (let i = 0; i < itemsToProcess.length; i++) {
      const { sku, qty } = itemsToProcess[i]
      const product = await getIapProductBySku(gameId, sku)

      if (!product) {
        return NextResponse.json(
          { error: `Product not found: ${sku}` },
          { status: 400 }
        )
      }

      if (!product.is_active) {
        return NextResponse.json(
          { error: `Product is not active: ${sku}` },
          { status: 400 }
        )
      }

      const amountCents = Math.round(product.price_usd * 100)
      totalCents += amountCents * qty

      steamItems.push({
        itemid: i + 1,  // 1-indexed
        qty,
        amount: amountCents,
        description: product.name,
        category: 'credits'
      })
    }

    // 8. Determine sandbox vs production. Sandbox is an explicit, auditable
    // property of the transaction — not "who is calling". Default: a dev-scope
    // key (game:edit) tests in sandbox; a player key transacts in production.
    // An explicit request flag overrides.
    const useSandbox = body.sandbox ?? (tokenKind(token) === 'developer')

    // 9. Generate order ID
    const orderId = generateSteamOrderId()

    // 10. Create Steam client and init transaction
    const steamClient = createSteamClient({
      useSandbox,
      appId: parseInt(steamConfig.steamAppId, 10),
      publisherKey: steamConfig.steamWebApiKey
    })

    const initResult = await steamClient.initTxn({
      orderId,
      steamId: body.steamId,
      items: steamItems,
      currency: body.currency || 'USD',
      language: body.language || 'en'
    })

    if (!initResult.success) {
      return NextResponse.json(
        { error: initResult.error || 'Failed to initiate Steam purchase' },
        { status: 500 }
      )
    }

    // 11. Store transaction in database
    await createSteamTransaction({
      game_id: gameId,
      steam_order_id: orderId.toString(),
      steam_id: body.steamId,
      user_id: authResult.userId,
      amount_cents: totalCents,
      currency: body.currency || 'USD',
      items: itemsToProcess,
      is_sandbox: useSandbox
    })

    // 12. Return result
    return NextResponse.json({
      success: true,
      orderId: orderId.toString(),
      transId: initResult.transId?.toString(),
      steamUrl: initResult.steamUrl,  // For web-based flow (optional)
      sandbox: useSandbox,
      message: useSandbox
        ? 'Transaction initiated in SANDBOX mode (no real charges)'
        : 'Transaction initiated. Steam overlay will prompt for payment.'
    })

  } catch (error) {
    console.error("Error initiating Steam purchase:", error)
    await captureApiError(error, "/api/steam/[gameId]/initiate", "POST")
    return NextResponse.json(
      { error: "Failed to initiate Steam purchase" },
      { status: 500 }
    )
  }
}
