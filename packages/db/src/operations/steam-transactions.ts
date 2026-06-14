/**
 * Steam Transactions Database Operations
 *
 * Manages Steam microtransaction records
 */

import { eq, and, or, desc, sql, inArray, gte } from "drizzle-orm"
import { db } from "../drizzle"
import { steam_transactions } from "../schema/schema"
import * as Sentry from "@sentry/nextjs"
import { randomUUID } from "crypto"

// ============================================
// Types
// ============================================

export type SteamTxnStatus =
  | 'pending'       // InitTxn called, waiting for user approval
  | 'authorized'    // User approved, waiting for finalize
  | 'finalized'     // FinalizeTxn succeeded
  | 'refunded'      // Refunded
  | 'chargedback'   // Chargeback
  | 'failed'        // Transaction failed

export interface SteamTransaction {
  id: string
  game_id: string
  steam_order_id: string          // bigint as string
  steam_trans_id: string | null   // bigint as string
  steam_id: string
  user_id: string | null

  amount_cents: number
  currency: string

  status: SteamTxnStatus

  credited_usd: number | null
  credited_currency: number | null
  display_amount: number | null
  owner_wallet_charged_usd: number | null

  initiated_at: string
  authorized_at: string | null
  finalized_at: string | null
  refunded_at: string | null

  items: any | null
  error_message: string | null

  /** Sandbox (test) vs production purchase — decided at initiate, read at finalize. */
  is_sandbox: boolean

  created_at: string
  updated_at: string
}

export interface CreateSteamTransactionInput {
  game_id: string
  steam_order_id: string  // Store as string to avoid BigInt issues
  steam_id: string
  user_id?: string
  amount_cents: number
  currency: string
  items?: any
  is_sandbox?: boolean
}

export interface UpdateSteamTransactionInput {
  steam_trans_id?: string  // Store as string to avoid BigInt issues
  status?: SteamTxnStatus
  credited_usd?: number
  credited_currency?: number
  display_amount?: number
  owner_wallet_charged_usd?: number
  authorized_at?: Date
  finalized_at?: Date
  refunded_at?: Date
  error_message?: string
}

// ============================================
// Core Functions
// ============================================

/**
 * Create a new Steam transaction record
 */
export async function createSteamTransaction(
  input: CreateSteamTransactionInput
): Promise<SteamTransaction> {
  try {
    const id = randomUUID()
    const [txn] = await db
      .insert(steam_transactions)
      .values({
        id,
        game_id: input.game_id,
        steam_order_id: input.steam_order_id,
        steam_id: input.steam_id,
        user_id: input.user_id || null,
        amount_cents: input.amount_cents,
        currency: input.currency,
        status: 'pending',
        items: input.items ? input.items : null,
        is_sandbox: input.is_sandbox ?? false,
        initiated_at: sql`CURRENT_TIMESTAMP`,
      })
      .returning()

    console.log(`[STEAM-TXN] Created transaction ${input.steam_order_id} for game ${input.game_id}`)
    return parseSteamTransaction(txn)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'steam-transactions', action: 'createSteamTransaction' },
      extra: { input }
    })
    throw new Error('Failed to create Steam transaction')
  }
}

/**
 * Get Steam transaction by order ID
 */
export async function getSteamTransactionByOrderId(
  steamOrderId: string
): Promise<SteamTransaction | null> {
  try {
    const [txn] = await db
      .select()
      .from(steam_transactions)
      .where(eq(steam_transactions.steam_order_id, steamOrderId))
      .limit(1)

    if (!txn) return null
    return parseSteamTransaction(txn)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'steam-transactions', action: 'getSteamTransactionByOrderId' },
      extra: { steamOrderId }
    })
    throw new Error('Failed to get Steam transaction')
  }
}

/**
 * Get Steam transaction by ID
 */
export async function getSteamTransaction(id: string): Promise<SteamTransaction | null> {
  try {
    const [txn] = await db
      .select()
      .from(steam_transactions)
      .where(eq(steam_transactions.id, id))
      .limit(1)

    if (!txn) return null
    return parseSteamTransaction(txn)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'steam-transactions', action: 'getSteamTransaction' },
      extra: { id }
    })
    throw new Error('Failed to get Steam transaction')
  }
}

/**
 * Update Steam transaction
 */
export async function updateSteamTransaction(
  id: string,
  input: UpdateSteamTransactionInput
): Promise<SteamTransaction> {
  try {
    // Build the update object dynamically
    const updateData: Record<string, any> = {
      updated_at: sql`CURRENT_TIMESTAMP`
    }

    if (input.steam_trans_id !== undefined) {
      updateData.steam_trans_id = input.steam_trans_id
    }
    if (input.status !== undefined) {
      updateData.status = input.status
    }
    if (input.credited_usd !== undefined) {
      updateData.credited_usd = input.credited_usd.toString()
    }
    if (input.credited_currency !== undefined) {
      updateData.credited_currency = input.credited_currency.toString()
    }
    if (input.display_amount !== undefined) {
      updateData.display_amount = input.display_amount.toString()
    }
    if (input.owner_wallet_charged_usd !== undefined) {
      updateData.owner_wallet_charged_usd = input.owner_wallet_charged_usd.toString()
    }
    if (input.authorized_at !== undefined) {
      updateData.authorized_at = input.authorized_at.toISOString()
    }
    if (input.finalized_at !== undefined) {
      updateData.finalized_at = input.finalized_at.toISOString()
    }
    if (input.refunded_at !== undefined) {
      updateData.refunded_at = input.refunded_at.toISOString()
    }
    if (input.error_message !== undefined) {
      updateData.error_message = input.error_message
    }

    const [txn] = await db
      .update(steam_transactions)
      .set(updateData)
      .where(eq(steam_transactions.id, id))
      .returning()

    if (!txn) {
      throw new Error('Steam transaction not found')
    }

    console.log(`[STEAM-TXN] Updated transaction ${id}: ${JSON.stringify(input)}`)
    return parseSteamTransaction(txn)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'steam-transactions', action: 'updateSteamTransaction' },
      extra: { id, input }
    })
    throw error instanceof Error ? error : new Error('Failed to update Steam transaction')
  }
}

/**
 * Update Steam transaction status
 */
export async function updateSteamTransactionStatus(
  id: string,
  status: SteamTxnStatus,
  additionalFields?: Partial<UpdateSteamTransactionInput>
): Promise<SteamTransaction> {
  return updateSteamTransaction(id, { status, ...additionalFields })
}

/**
 * Get pending transactions for a game (for polling)
 */
export async function getPendingSteamTransactions(
  gameId: string
): Promise<SteamTransaction[]> {
  try {
    const txns = await db
      .select()
      .from(steam_transactions)
      .where(
        and(
          eq(steam_transactions.game_id, gameId),
          inArray(steam_transactions.status, ['pending', 'authorized'])
        )
      )
      .orderBy(desc(steam_transactions.created_at))
      .limit(100)

    return txns.map(parseSteamTransaction)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'steam-transactions', action: 'getPendingSteamTransactions' },
      extra: { gameId }
    })
    throw new Error('Failed to get pending Steam transactions')
  }
}

/**
 * Get finalized transactions within a time range (for settlement checking)
 */
export async function getFinalizedSteamTransactions(
  gameId: string,
  since: Date
): Promise<SteamTransaction[]> {
  try {
    const txns = await db
      .select()
      .from(steam_transactions)
      .where(
        and(
          eq(steam_transactions.game_id, gameId),
          eq(steam_transactions.status, 'finalized'),
          gte(steam_transactions.finalized_at, since.toISOString())
        )
      )
      .orderBy(desc(steam_transactions.finalized_at))
      .limit(1000)

    return txns.map(parseSteamTransaction)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'steam-transactions', action: 'getFinalizedSteamTransactions' },
      extra: { gameId, since: since.toISOString() }
    })
    throw new Error('Failed to get finalized Steam transactions')
  }
}

/**
 * Get transactions by Steam ID (for user history)
 */
export async function getSteamTransactionsBySteamId(
  steamId: string,
  gameId?: string,
  limit: number = 50
): Promise<SteamTransaction[]> {
  try {
    let txns
    if (gameId) {
      txns = await db
        .select()
        .from(steam_transactions)
        .where(
          and(
            eq(steam_transactions.steam_id, steamId),
            eq(steam_transactions.game_id, gameId)
          )
        )
        .orderBy(desc(steam_transactions.created_at))
        .limit(limit)
    } else {
      txns = await db
        .select()
        .from(steam_transactions)
        .where(eq(steam_transactions.steam_id, steamId))
        .orderBy(desc(steam_transactions.created_at))
        .limit(limit)
    }

    return txns.map(parseSteamTransaction)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'steam-transactions', action: 'getSteamTransactionsBySteamId' },
      extra: { steamId, gameId }
    })
    throw new Error('Failed to get Steam transactions by Steam ID')
  }
}

// ============================================
// Helper Functions
// ============================================

function parseSteamTransaction(row: Record<string, unknown>): SteamTransaction {
  return {
    id: String(row.id),
    game_id: String(row.game_id),
    steam_order_id: String(row.steam_order_id),
    steam_trans_id: row.steam_trans_id ? String(row.steam_trans_id) : null,
    steam_id: String(row.steam_id),
    user_id: row.user_id ? String(row.user_id) : null,
    amount_cents: Number(row.amount_cents),
    currency: String(row.currency),
    status: row.status as SteamTxnStatus,
    credited_usd: row.credited_usd ? Number(row.credited_usd) : null,
    credited_currency: row.credited_currency ? Number(row.credited_currency) : null,
    display_amount: row.display_amount ? Number(row.display_amount) : null,
    owner_wallet_charged_usd: row.owner_wallet_charged_usd ? Number(row.owner_wallet_charged_usd) : null,
    initiated_at: String(row.initiated_at),
    authorized_at: row.authorized_at ? String(row.authorized_at) : null,
    finalized_at: row.finalized_at ? String(row.finalized_at) : null,
    refunded_at: row.refunded_at ? String(row.refunded_at) : null,
    items: row.items || null,
    error_message: row.error_message ? String(row.error_message) : null,
    is_sandbox: Boolean(row.is_sandbox),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at)
  }
}
