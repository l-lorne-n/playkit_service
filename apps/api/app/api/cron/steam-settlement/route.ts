/**
 * Steam Settlement Polling Cron Job
 *
 * GET /api/cron/steam-settlement
 *
 * Runs every 15 minutes (configured in vercel.json) to:
 * 1. Poll Steam GetReport API for transaction status changes
 * 2. Handle refunds - reverse player wallet credit, return funds to owner
 * 3. Handle chargebacks - same as refunds, but logged differently
 *
 * Vercel Cron: every 15 minutes (0,15,30,45 * * * *)
 */

import { NextRequest, NextResponse } from "next/server"
import { db } from "@playkit/db"
import { games } from "@playkit/db/schema"
import { eq, and, isNotNull, ne } from "@playkit/db/orm"
import { sql } from "@playkit/db/orm"
import { getGameById, getGameSteamConfig } from "@playkit/db/operations/games"
import {
  getSteamTransaction,
  getSteamTransactionByOrderId,
  updateSteamTransaction,
  type SteamTxnStatus
} from "@playkit/db/operations/steam-transactions"
import { handleChannelRefund, rechargeWallet } from "@/lib/database"
import { createSteamClient, type TxnStatus } from "@/lib/steam/microtxn"
import { captureApiError } from "@playkit/common/sentry"
import * as Sentry from "@sentry/nextjs"

// Map Steam status to our internal status
function mapSteamStatus(steamStatus: TxnStatus): SteamTxnStatus | null {
  switch (steamStatus) {
    case 'Refunded':
    case 'PartialRefund':
    case 'RefundedSuspectedFraud':
    case 'RefundedFriendlyFraud':
      return 'refunded'
    case 'Chargedback':
      return 'chargedback'
    case 'Failed':
      return 'failed'
    case 'Succeeded':
      return 'finalized'
    case 'Approved':
      return 'authorized'
    case 'Init':
      return 'pending'
    default:
      return null
  }
}

// Get all games with Steam configuration
async function getSteamGames(): Promise<Array<{ id: string; ownerId: string }>> {
  const steamGames = await db
    .select({
      id: games.id,
      owner_id: games.owner_id
    })
    .from(games)
    .where(
      and(
        sql`${games.channel_type} LIKE 'steam_%'`,
        isNotNull(games.steam_app_id),
        ne(games.steam_app_id, ''),
        eq(games.is_suspended, false)
      )
    )

  return steamGames.map(g => ({
    id: String(g.id),
    ownerId: String(g.owner_id)
  }))
}

// Process a single transaction status change
async function processStatusChange(
  gameId: string,
  ownerId: string,
  orderId: string,
  newStatus: SteamTxnStatus,
  steamStatus: TxnStatus
): Promise<{ processed: boolean; action?: string; error?: string }> {
  try {
    // Get our transaction record
    const txn = await getSteamTransactionByOrderId(orderId)
    if (!txn) {
      console.log(`[STEAM-CRON] Transaction ${orderId} not found in database, skipping`)
      return { processed: false, error: 'Transaction not found' }
    }

    // Skip if already in final state matching the new status
    if (txn.status === newStatus) {
      return { processed: false, action: 'already_processed' }
    }

    // Handle refunds and chargebacks
    if (newStatus === 'refunded' || newStatus === 'chargedback') {
      const isChargeback = newStatus === 'chargedback'
      const actionType = isChargeback ? 'chargeback' : 'refund'

      console.log(`[STEAM-CRON] Processing ${actionType} for order ${orderId}`)

      // Only process if the transaction was previously finalized
      if (txn.status !== 'finalized') {
        console.log(`[STEAM-CRON] Transaction ${orderId} was not finalized (status: ${txn.status}), updating status only`)
        await updateSteamTransaction(txn.id, {
          status: newStatus,
          refunded_at: new Date(),
          error_message: `Steam ${actionType}: ${steamStatus}`
        })
        return { processed: true, action: `status_updated_to_${newStatus}` }
      }

      // 1. Deduct from player's channel wallet (reverse the credit)
      if (txn.user_id && txn.credited_usd) {
        try {
          await handleChannelRefund(gameId, txn.user_id, txn.credited_usd, {
            steamTransactionId: txn.id,
            referenceId: orderId,
            transactionType: isChargeback ? 'chargeback' : 'refund',
            description: `Steam ${actionType}: Order ${orderId}`
          })
          console.log(`[STEAM-CRON] Deducted ${txn.credited_usd} USD from player ${txn.user_id} channel wallet`)
        } catch (error: any) {
          console.error(`[STEAM-CRON] Failed to deduct from player wallet:`, error)
          // Continue anyway - we need to return funds to owner
        }
      }

      // 2. Return funds to owner's unified wallet (if we charged them)
      if (txn.owner_wallet_charged_usd && txn.owner_wallet_charged_usd > 0) {
        try {
          await rechargeWallet(ownerId, txn.owner_wallet_charged_usd, {
            paymentMethod: `steam_${actionType}_return`,
            paymentId: orderId,
            description: `Steam ${actionType} return: Order ${orderId}`,
            metadata: {
              reference_type: `steam_${actionType}_return`,
              steam_order_id: orderId,
              original_charged_usd: txn.owner_wallet_charged_usd
            }
          })
          console.log(`[STEAM-CRON] Returned ${txn.owner_wallet_charged_usd} USD to owner ${ownerId}`)
        } catch (error: any) {
          console.error(`[STEAM-CRON] Failed to return funds to owner:`, error)
          Sentry.captureException(error, {
            tags: { module: 'steam-cron', action: 'return_owner_funds' },
            extra: { orderId, ownerId, amount: txn.owner_wallet_charged_usd }
          })
        }
      }

      // 3. Update transaction record
      await updateSteamTransaction(txn.id, {
        status: newStatus,
        refunded_at: new Date(),
        error_message: `Steam ${actionType}: ${steamStatus}`
      })

      return { processed: true, action: actionType }
    }

    // Handle other status changes (just update the record)
    await updateSteamTransaction(txn.id, {
      status: newStatus
    })

    return { processed: true, action: `status_updated_to_${newStatus}` }
  } catch (error: any) {
    console.error(`[STEAM-CRON] Error processing order ${orderId}:`, error)
    return { processed: false, error: error.message }
  }
}

export async function GET(request: NextRequest) {
  try {
    // Verify this is from Vercel Cron (or allow in development)
    const authHeader = request.headers.get('authorization')
    const cronSecret = process.env.CRON_SECRET

    if (process.env.NODE_ENV === 'production') {
      if (!cronSecret) {
        console.error('[STEAM-CRON] CRON_SECRET not configured')
        return NextResponse.json({ error: 'Cron not configured' }, { status: 500 })
      }

      if (authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
    }

    console.log('[STEAM-CRON] Starting Steam settlement polling...')

    // Get all Steam games
    const steamGames = await getSteamGames()
    console.log(`[STEAM-CRON] Found ${steamGames.length} Steam games to check`)

    if (steamGames.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No Steam games configured',
        gamesChecked: 0,
        transactionsProcessed: 0
      })
    }

    // Time range: last 30 minutes (with some overlap for safety)
    const endTime = new Date()
    const startTime = new Date(endTime.getTime() - 30 * 60 * 1000)

    let totalTransactionsChecked = 0
    let totalProcessed = 0
    const results: Array<{
      gameId: string
      transactionsChecked: number
      processed: number
      errors: string[]
    }> = []

    // Process each game
    for (const game of steamGames) {
      try {
        // Get Steam config for this game (includes decrypted API key)
        const steamConfig = await getGameSteamConfig(game.id)
        if (!steamConfig?.steamAppId || !steamConfig?.steamWebApiKey) {
          console.log(`[STEAM-CRON] Game ${game.id} missing Steam config, skipping`)
          results.push({
            gameId: game.id,
            transactionsChecked: 0,
            processed: 0,
            errors: ['Steam not fully configured (missing App ID or Web API Key)']
          })
          continue
        }

        // Create Steam client (use production API for settlement checking)
        const steamClient = createSteamClient({
          useSandbox: false,  // Always use production API for settlement
          appId: parseInt(steamConfig.steamAppId, 10),
          publisherKey: steamConfig.steamWebApiKey
        })

        // Get settlement report
        const report = await steamClient.getReport('GAMESALES', startTime, endTime)

        if (!report.success) {
          console.error(`[STEAM-CRON] Failed to get report for game ${game.id}: ${report.error}`)
          results.push({
            gameId: game.id,
            transactionsChecked: 0,
            processed: 0,
            errors: [report.error || 'Failed to get report']
          })
          continue
        }

        const gameErrors: string[] = []
        let gameProcessed = 0

        // Process each transaction in the report
        for (const txn of report.transactions) {
          totalTransactionsChecked++
          const orderId = txn.orderid.toString()
          const newStatus = mapSteamStatus(txn.status)

          if (!newStatus) {
            console.log(`[STEAM-CRON] Unknown status ${txn.status} for order ${orderId}`)
            continue
          }

          // Only process refunds, chargebacks, and failures
          if (newStatus !== 'refunded' && newStatus !== 'chargedback' && newStatus !== 'failed') {
            continue
          }

          const result = await processStatusChange(
            game.id,
            game.ownerId,
            orderId,
            newStatus,
            txn.status
          )

          if (result.processed) {
            gameProcessed++
            totalProcessed++
            console.log(`[STEAM-CRON] Processed ${result.action} for order ${orderId}`)
          } else if (result.error && result.error !== 'Transaction not found') {
            gameErrors.push(`Order ${orderId}: ${result.error}`)
          }
        }

        results.push({
          gameId: game.id,
          transactionsChecked: report.transactions.length,
          processed: gameProcessed,
          errors: gameErrors
        })

      } catch (error: any) {
        console.error(`[STEAM-CRON] Error processing game ${game.id}:`, error)
        results.push({
          gameId: game.id,
          transactionsChecked: 0,
          processed: 0,
          errors: [error.message]
        })
      }
    }

    console.log(`[STEAM-CRON] Completed. Checked ${totalTransactionsChecked} transactions, processed ${totalProcessed}`)

    return NextResponse.json({
      success: true,
      gamesChecked: steamGames.length,
      transactionsChecked: totalTransactionsChecked,
      transactionsProcessed: totalProcessed,
      timeRange: {
        start: startTime.toISOString(),
        end: endTime.toISOString()
      },
      results
    })

  } catch (error) {
    console.error('[STEAM-CRON] Fatal error:', error)
    await captureApiError(error, '/api/cron/steam-settlement', 'GET')
    return NextResponse.json(
      { error: 'Steam settlement polling failed' },
      { status: 500 }
    )
  }
}
