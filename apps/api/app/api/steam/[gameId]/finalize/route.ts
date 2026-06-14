/**
 * Steam Microtransaction - Finalize Purchase
 *
 * POST /api/steam/[gameId]/finalize
 *
 * Finalizes a Steam in-app purchase after user approval.
 * Called after receiving MicroTxnAuthorizationResponse_t callback.
 *
 * Flow:
 * 1. Verify the transaction exists and is in 'authorized' state
 * 2. Call Steam FinalizeTxn API
 * 3. Process wallet operations based on mode:
 *    - SANDBOX MODE (developer token):
 *      - Skip owner wallet charge (no real payment)
 *      - Skip channel wallet credit (would create money from nothing)
 *      - Only recharge token's available_balance (restore spending quota)
 *    - PRODUCTION MODE (player token):
 *      - Charge owner's wallet (developer pays for player's AI credits)
 *      - Credit player's channel wallet (player gets in-game currency)
 * 4. Update transaction record
 */

import { NextRequest, NextResponse } from "next/server"
import { verifyBearerToken, verifyGameAccess } from "@/lib/auth/token-middleware"
import { getGameById, getGameSteamConfig } from "@playkit/db"
import {
  getSteamTransactionByOrderId,
  updateSteamTransaction,
  updateSteamTransactionStatus
} from "@playkit/db"
import { getIapProductBySku } from "@playkit/db"
import { rechargeChannelWallet } from "@playkit/db"
import { chargeWallet } from "@playkit/db"
import { rechargeTokenBalance } from "@playkit/db"
import { getGameCurrencyConfig, usdToDisplayAmountSync } from "@playkit/db"
import { createSteamClient } from "@/lib/steam/microtxn"
import { captureApiError } from "@playkit/common/sentry"

interface FinalizeRequest {
  orderId: string            // Steam Order ID (from initiate response or callback)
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
    // game — reject global/JWT credentials.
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

    // 3. Parse request body
    const body: FinalizeRequest = await request.json()

    if (!body.orderId) {
      return NextResponse.json(
        { error: "orderId is required" },
        { status: 400 }
      )
    }

    // 4. Get transaction record
    const txn = await getSteamTransactionByOrderId(body.orderId)
    if (!txn) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 }
      )
    }

    // Verify transaction belongs to this game
    if (txn.game_id !== gameId) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 }
      )
    }

    // 5. Check transaction status
    if (txn.status === 'finalized') {
      // Already finalized - return success with existing data
      return NextResponse.json({
        success: true,
        orderId: txn.steam_order_id,
        newBalance: txn.credited_currency,
        message: 'Transaction already finalized'
      })
    }

    if (txn.status !== 'pending' && txn.status !== 'authorized') {
      return NextResponse.json(
        { error: `Transaction cannot be finalized. Current status: ${txn.status}` },
        { status: 400 }
      )
    }

    // 6. Get game and Steam config
    const game = await getGameById(gameId)
    if (!game) {
      return NextResponse.json(
        { error: "Game not found" },
        { status: 404 }
      )
    }

    const steamConfig = await getGameSteamConfig(gameId)
    if (!steamConfig?.steamAppId || !steamConfig?.steamWebApiKey) {
      return NextResponse.json(
        { error: "Steam is not configured for this game. Please configure Steam App ID and Web API Key in Dashboard." },
        { status: 400 }
      )
    }

    // 7. Sandbox vs production is read from the transaction (decided + persisted
    // at initiate), NOT recomputed from the current caller — this closes the
    // initiate-as-X / finalize-as-Y mismatch that could fabricate/destroy money.
    const useSandbox = txn.is_sandbox

    // 8. Call Steam FinalizeTxn
    const steamClient = createSteamClient({
      useSandbox,
      appId: parseInt(steamConfig.steamAppId, 10),
      publisherKey: steamConfig.steamWebApiKey
    })

    const orderId = BigInt(body.orderId)
    const finalizeResult = await steamClient.finalizeTxn(orderId)

    if (!finalizeResult.success) {
      // Update transaction with error
      await updateSteamTransaction(txn.id, {
        status: 'failed',
        error_message: finalizeResult.error
      })

      return NextResponse.json(
        { error: finalizeResult.error || 'Failed to finalize Steam purchase' },
        { status: 500 }
      )
    }

    // 9. Get currency config and product for calculations
    const currencyConfig = await getGameCurrencyConfig(gameId)
    const purchaseUsd = txn.amount_cents / 100

    // Get product recharge_rate from transaction items
    let rechargeRate = 1.0 // Default for standalone
    if (txn.items && Array.isArray(txn.items) && txn.items.length > 0) {
      const firstItem = txn.items[0] as { sku: string; qty: number }
      if (firstItem.sku) {
        const product = await getIapProductBySku(gameId, firstItem.sku)
        if (product) {
          // 入账倍率必须是有限正数：0/负数/NaN 会让玩家付款后入账为零或负数
          const rate = Number(product.recharge_rate)
          if (Number.isFinite(rate) && rate > 0) {
            rechargeRate = rate
          } else {
            console.error(`[STEAM-TXN] Invalid recharge_rate ${product.recharge_rate} on product ${firstItem.sku}, falling back to 1.0`)
          }
        }
      }
    }

    const creditedUsd = purchaseUsd * rechargeRate
    const displayAmount = usdToDisplayAmountSync(creditedUsd, currencyConfig)

    // 10. Process wallet operations based on mode
    let ownerWalletChargedUsd = 0
    let tokenBalanceRecharged = false

    if (useSandbox) {
      // ========================================
      // SANDBOX MODE (Developer Token)
      // ========================================
      // - 不扣组织钱包（没有真实 Steam 支付发生）
      // - 不充 channel_wallet（否则钱凭空出现）
      // - 只增加 Token 可用额度（恢复消费配额）
      console.log(`[STEAM-TXN] Sandbox mode: Recharging token balance for order ${body.orderId}`)

      try {
        await rechargeTokenBalance(token.id, creditedUsd)
        tokenBalanceRecharged = true
        console.log(`[STEAM-TXN] Sandbox mode: Recharged $${creditedUsd.toFixed(6)} to token ${token.id}`)
      } catch (error: any) {
        console.error('Failed to recharge token balance:', error)
        // Continue anyway - this is sandbox mode, not critical
      }
    } else {
      // ========================================
      // PRODUCTION MODE (Player Token)
      // ========================================
      // - 扣 owner wallet（开发者为玩家提供 AI 额度）
      // - 充 channel_wallet（玩家获得游戏内货币）

      // 10a. Charge owner's wallet
      try {
        const ownerId = game.owner_id
        if (!ownerId) {
          throw new Error('Game has no owner configured')
        }

        // Charge owner's unified wallet for the credited amount
        // (Steam already took their cut from the player, so we charge the actual credited amount)
        await chargeWallet(
          ownerId,
          creditedUsd,
          {
            gameId,
            modelUsageId: `steam-iap-${body.orderId}`,
            modelName: 'steam_iap',
            provider: 'steam',
            promptTokens: 0,
            completionTokens: 0,
            totalTokens: 0,
            description: `Steam IAP: Order ${body.orderId}`,
            isDeveloperContext: true  // 开发者上下文，使用开发者超支额度
          }
        )
        ownerWalletChargedUsd = creditedUsd
      } catch (error: any) {
        console.error('Failed to charge owner wallet:', error)

        // Mark transaction as failed due to insufficient owner funds
        await updateSteamTransaction(txn.id, {
          status: 'failed',
          error_message: `Owner wallet charge failed: ${error.message}`
        })

        return NextResponse.json(
          { error: 'Insufficient developer credits. Please contact support.' },
          { status: 402 }
        )
      }

      // 10b. Credit player's channel wallet
      const playerId = txn.user_id
      if (!playerId) {
        console.error('Transaction has no user_id, cannot credit wallet')
        // Still mark as finalized since Steam charge succeeded
      } else {
        try {
          await rechargeChannelWallet(gameId, playerId, creditedUsd, {
            referenceId: body.orderId,
            description: `Steam IAP: Order ${body.orderId}`,
            metadata: {
              reference_type: 'steam_iap',
              steam_order_id: body.orderId,
              amount_cents: txn.amount_cents,
              currency: txn.currency
            }
          })
        } catch (error: any) {
          console.error('Failed to credit player wallet:', error)
          // Continue anyway - the player paid, we need to track this
        }
      }
    }

    // 12. Update transaction record
    await updateSteamTransaction(txn.id, {
      steam_trans_id: finalizeResult.transId?.toString(),
      status: 'finalized',
      credited_usd: creditedUsd,
      credited_currency: displayAmount,
      owner_wallet_charged_usd: ownerWalletChargedUsd,
      finalized_at: new Date()
    })

    // 13. Get updated balance
    let newBalance = displayAmount
    // Could fetch actual balance here if needed based on txn.user_id

    // 14. Return success
    return NextResponse.json({
      success: true,
      orderId: body.orderId,
      transId: finalizeResult.transId?.toString(),
      creditedAmount: displayAmount,  // Display currency amount
      newBalance: newBalance,          // Updated balance (display currency)
      sandbox: useSandbox,
      tokenBalanceRecharged,           // Whether token balance was recharged (sandbox only)
      message: useSandbox
        ? 'Purchase completed in SANDBOX mode (token balance recharged, no real money transferred)'
        : 'Purchase completed successfully'
    })

  } catch (error) {
    console.error("Error finalizing Steam purchase:", error)
    await captureApiError(error, "/api/steam/[gameId]/finalize", "POST")
    return NextResponse.json(
      { error: "Failed to finalize Steam purchase" },
      { status: 500 }
    )
  }
}
