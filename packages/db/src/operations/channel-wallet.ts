/**
 * 渠道玩家钱包服务模块
 *
 * 用于非standalone渠道（如Steam）的玩家钱包操作
 * 每个渠道(game_id)的玩家有独立的钱包
 *
 * ## 与unified_wallet的区别
 * - unified_wallet: standalone渠道玩家使用，可跨游戏
 * - channel_player_wallets: 非standalone渠道玩家使用，每个渠道独立
 */

import { eq, and, desc, sql as drizzleSql } from "drizzle-orm"
import { db } from "../drizzle"
import { channel_player_wallets, channel_wallet_transactions } from "../schema/schema"
import * as Sentry from "@sentry/nextjs"

// ============================================
// 类型定义
// ============================================

export interface ChannelWallet {
  id: string
  game_id: string
  user_id: string
  balance_usd: number
  total_recharged_usd: number
  total_consumed_usd: number
  is_active: boolean
  max_overdraft_usd: number
  created_at: string
  updated_at: string
}

export interface ChannelWalletTransaction {
  id: string
  wallet_id: string
  game_id: string
  user_id: string
  transaction_type: ChannelTransactionType
  amount_usd: number
  balance_before_usd: number
  balance_after_usd: number
  model_usage_id: string | null
  steam_transaction_id: string | null
  model_name: string | null
  provider: string | null
  prompt_tokens: number | null
  completion_tokens: number | null
  total_tokens: number | null
  description: string | null
  reference_id: string | null
  metadata: Record<string, unknown> | null
  created_at: string
}

export type ChannelTransactionType =
  | 'recharge'      // 通过IAP充值
  | 'consumption'   // AI调用消费
  | 'refund'        // Steam退款
  | 'chargeback'    // Steam拒付
  | 'adjustment'    // 管理员调整

export interface ChannelChargeOptions {
  modelUsageId?: string
  modelName: string
  provider: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  description?: string
}

export interface ChannelRechargeOptions {
  steamTransactionId?: string
  referenceId?: string
  description?: string
  metadata?: Record<string, unknown>
}

export interface ChannelChargeResult {
  success: boolean
  newBalance: number
  transactionId?: string
  error?: string
}

// ============================================
// 核心功能函数
// ============================================

/**
 * 获取或创建渠道钱包
 */
export async function ensureChannelWallet(gameId: string, userId: string): Promise<ChannelWallet> {
  try {
    // 尝试获取现有钱包
    const existing = await db
      .select()
      .from(channel_player_wallets)
      .where(
        and(
          eq(channel_player_wallets.game_id, gameId),
          eq(channel_player_wallets.user_id, userId)
        )
      )

    if (existing.length > 0) {
      return parseChannelWallet(existing[0])
    }

    // 创建新钱包
    const id = crypto.randomUUID()
    const walletResult = await db
      .insert(channel_player_wallets)
      .values({
        id,
        game_id: gameId,
        user_id: userId,
        balance_usd: '0',
      })
      .returning()

    console.log(`[CHANNEL-WALLET] Created new wallet for game ${gameId}, user ${userId}`)
    return parseChannelWallet(walletResult[0])
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'channel-wallet', action: 'ensureChannelWallet' },
      extra: { gameId, userId }
    })
    throw new Error('Failed to ensure channel wallet')
  }
}

/**
 * 获取渠道钱包
 */
export async function getChannelWallet(gameId: string, userId: string): Promise<ChannelWallet | null> {
  try {
    const walletResult = await db
      .select()
      .from(channel_player_wallets)
      .where(
        and(
          eq(channel_player_wallets.game_id, gameId),
          eq(channel_player_wallets.user_id, userId)
        )
      )

    if (walletResult.length === 0) {
      return null
    }

    return parseChannelWallet(walletResult[0])
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'channel-wallet', action: 'getChannelWallet' },
      extra: { gameId, userId }
    })
    throw new Error('Failed to get channel wallet')
  }
}

/**
 * 获取渠道钱包余额
 */
export async function getChannelWalletBalance(gameId: string, userId: string): Promise<number> {
  const wallet = await getChannelWallet(gameId, userId)
  return wallet?.balance_usd ?? 0
}

/**
 * 检查渠道钱包余额是否足够
 */
export async function checkChannelBalance(gameId: string, userId: string, requiredUsd: number): Promise<boolean> {
  const wallet = await getChannelWallet(gameId, userId)
  if (!wallet) return false
  return wallet.balance_usd >= requiredUsd
}

/**
 * 充值渠道钱包（用于IAP充值）
 */
export async function rechargeChannelWallet(
  gameId: string,
  userId: string,
  amountUsd: number,
  options: ChannelRechargeOptions = {}
): Promise<ChannelWallet> {
  const { steamTransactionId, referenceId, description, metadata } = options

  // 金额必须是有限正数：NaN/Infinity 会把余额写成非法值，负数会变成扣款
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    throw new Error(`Invalid recharge amount: ${amountUsd}`)
  }

  try {
    const wallet = await ensureChannelWallet(gameId, userId)

    const result = await db.transaction(async (tx) => {
      // 相对增量更新：并发充值/扣费时不会基于过期余额互相覆盖
      const updatedWallet = await tx
        .update(channel_player_wallets)
        .set({
          balance_usd: drizzleSql`${channel_player_wallets.balance_usd} + ${amountUsd}`,
          total_recharged_usd: drizzleSql`${channel_player_wallets.total_recharged_usd} + ${amountUsd}`,
          updated_at: drizzleSql`CURRENT_TIMESTAMP`,
        })
        .where(
          and(
            eq(channel_player_wallets.game_id, gameId),
            eq(channel_player_wallets.user_id, userId)
          )
        )
        .returning()

      const balanceAfter = Number(updatedWallet[0].balance_usd)
      const balanceBefore = balanceAfter - amountUsd

      // 记录交易
      const transactionId = crypto.randomUUID()
      await tx
        .insert(channel_wallet_transactions)
        .values({
          id: transactionId,
          wallet_id: wallet.id,
          game_id: gameId,
          user_id: userId,
          transaction_type: 'recharge',
          amount_usd: amountUsd.toString(),
          balance_before_usd: balanceBefore.toString(),
          balance_after_usd: balanceAfter.toString(),
          steam_transaction_id: steamTransactionId || null,
          reference_id: referenceId || null,
          description: description || 'Channel wallet recharge',
          metadata: metadata || null,
        })

      return updatedWallet[0]
    })

    console.log(`[CHANNEL-WALLET] Recharged $${amountUsd.toFixed(8)} for game ${gameId}, user ${userId}. New balance: $${Number(result.balance_usd).toFixed(8)}`)
    return parseChannelWallet(result)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'channel-wallet', action: 'rechargeChannelWallet' },
      extra: { gameId, userId, amountUsd }
    })
    throw new Error('Failed to recharge channel wallet')
  }
}

/**
 * 消费扣款（用于AI调用）
 */
export async function chargeChannelWallet(
  gameId: string,
  userId: string,
  amountUsd: number,
  options: ChannelChargeOptions
): Promise<ChannelChargeResult> {
  const {
    modelUsageId,
    modelName,
    provider,
    promptTokens,
    completionTokens,
    totalTokens,
    description
  } = options

  // 金额必须是有限正数：NaN/Infinity 会损坏余额，负数会变成凭空充值
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    return { success: false, newBalance: 0, error: `Invalid charge amount: ${amountUsd}` }
  }

  try {
    const wallet = await getChannelWallet(gameId, userId)
    if (!wallet) {
      return { success: false, newBalance: 0, error: 'Channel wallet not found' }
    }

    if (!wallet.is_active) {
      return { success: false, newBalance: wallet.balance_usd, error: 'Channel wallet is suspended' }
    }

    const balanceBefore = wallet.balance_usd
    const maxOverdraft = wallet.max_overdraft_usd
    const balanceAfter = balanceBefore - amountUsd

    // 检查余额是否足够（考虑透支额度，默认0 = 不允许透支）
    if (balanceAfter < -maxOverdraft) {
      return {
        success: false,
        newBalance: balanceBefore,
        error: `Insufficient channel balance. Required: $${amountUsd.toFixed(6)}, Available: $${balanceBefore.toFixed(6)}, Overdraft limit: $${maxOverdraft.toFixed(2)}`
      }
    }

    const transactionId = crypto.randomUUID()

    const result = await db.transaction(async (tx) => {
      // 相对增量 + 条件更新：余额检查与扣款在同一条语句内原子完成，
      // 并发扣费不会基于过期余额互相覆盖，也无法绕过透支额度
      const updatedWallet = await tx
        .update(channel_player_wallets)
        .set({
          balance_usd: drizzleSql`${channel_player_wallets.balance_usd} - ${amountUsd}`,
          total_consumed_usd: drizzleSql`${channel_player_wallets.total_consumed_usd} + ${amountUsd}`,
          updated_at: drizzleSql`CURRENT_TIMESTAMP`,
        })
        .where(
          and(
            eq(channel_player_wallets.game_id, gameId),
            eq(channel_player_wallets.user_id, userId),
            drizzleSql`${channel_player_wallets.balance_usd} - ${amountUsd} >= ${-maxOverdraft}`
          )
        )
        .returning()

      if (updatedWallet.length === 0) {
        throw new Error(
          `Insufficient channel balance. Required: $${amountUsd.toFixed(6)}, Available: $${balanceBefore.toFixed(6)}, Overdraft limit: $${maxOverdraft.toFixed(2)}`
        )
      }

      const freshBalanceAfter = Number(updatedWallet[0].balance_usd)
      const freshBalance = freshBalanceAfter + amountUsd

      // 记录交易
      await tx
        .insert(channel_wallet_transactions)
        .values({
          id: transactionId,
          wallet_id: wallet.id,
          game_id: gameId,
          user_id: userId,
          transaction_type: 'consumption',
          amount_usd: (-amountUsd).toString(),
          balance_before_usd: freshBalance.toString(),
          balance_after_usd: freshBalanceAfter.toString(),
          model_usage_id: modelUsageId || null,
          model_name: modelName,
          provider: provider,
          prompt_tokens: promptTokens,
          completion_tokens: completionTokens,
          total_tokens: totalTokens,
          description: description || `API call: ${modelName}`,
        })

      return { updatedWallet: updatedWallet[0], freshBalance, freshBalanceAfter }
    })

    console.log(`[CHANNEL-WALLET] Charged $${amountUsd.toFixed(6)} from game ${gameId}, user ${userId}. New balance: $${result.freshBalanceAfter.toFixed(6)}`)

    return {
      success: true,
      newBalance: Number(result.updatedWallet.balance_usd),
      transactionId
    }
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'channel-wallet', action: 'chargeChannelWallet' },
      extra: { gameId, userId, amountUsd, modelName }
    })
    return {
      success: false,
      newBalance: 0,
      error: error instanceof Error ? error.message : 'Failed to charge channel wallet'
    }
  }
}

/**
 * 处理退款（从玩家钱包扣回）
 */
export async function handleChannelRefund(
  gameId: string,
  userId: string,
  amountUsd: number,
  options: {
    steamTransactionId?: string
    referenceId?: string
    transactionType?: 'refund' | 'chargeback'
    description?: string
  } = {}
): Promise<ChannelChargeResult> {
  const {
    steamTransactionId,
    referenceId,
    transactionType = 'refund',
    description
  } = options

  try {
    const wallet = await getChannelWallet(gameId, userId)
    if (!wallet) {
      return { success: false, newBalance: 0, error: 'Channel wallet not found' }
    }

    const balanceBefore = wallet.balance_usd
    // 退款时从玩家钱包扣回，余额可能变为负数（如果玩家已消费）
    const balanceAfter = balanceBefore - amountUsd

    const transactionId = crypto.randomUUID()

    const result = await db.transaction(async (tx) => {
      // 更新钱包余额
      const updatedWallet = await tx
        .update(channel_player_wallets)
        .set({
          balance_usd: balanceAfter.toString(),
          total_recharged_usd: drizzleSql`${channel_player_wallets.total_recharged_usd} - ${amountUsd}`,
          updated_at: drizzleSql`CURRENT_TIMESTAMP`,
        })
        .where(
          and(
            eq(channel_player_wallets.game_id, gameId),
            eq(channel_player_wallets.user_id, userId)
          )
        )
        .returning()

      // 记录交易
      await tx
        .insert(channel_wallet_transactions)
        .values({
          id: transactionId,
          wallet_id: wallet.id,
          game_id: gameId,
          user_id: userId,
          transaction_type: transactionType,
          amount_usd: (-amountUsd).toString(),
          balance_before_usd: balanceBefore.toString(),
          balance_after_usd: balanceAfter.toString(),
          steam_transaction_id: steamTransactionId || null,
          reference_id: referenceId || null,
          description: description || `${transactionType === 'chargeback' ? 'Chargeback' : 'Refund'}: ${referenceId || 'N/A'}`,
        })

      return updatedWallet[0]
    })

    console.log(`[CHANNEL-WALLET] ${transactionType} $${amountUsd.toFixed(6)} from game ${gameId}, user ${userId}. New balance: $${balanceAfter.toFixed(6)}`)

    return {
      success: true,
      newBalance: Number(result.balance_usd),
      transactionId
    }
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'channel-wallet', action: 'handleChannelRefund' },
      extra: { gameId, userId, amountUsd, transactionType }
    })
    return {
      success: false,
      newBalance: 0,
      error: error instanceof Error ? error.message : 'Failed to process refund'
    }
  }
}

/**
 * 获取渠道钱包交易记录
 */
export async function getChannelTransactions(
  gameId: string,
  userId: string,
  options?: {
    type?: ChannelTransactionType
    limit?: number
    offset?: number
  }
): Promise<ChannelWalletTransaction[]> {
  const { type, limit = 50, offset = 0 } = options || {}

  try {
    let query = db
      .select()
      .from(channel_wallet_transactions)
      .where(
        and(
          eq(channel_wallet_transactions.game_id, gameId),
          eq(channel_wallet_transactions.user_id, userId),
          type ? eq(channel_wallet_transactions.transaction_type, type) : undefined
        )
      )
      .orderBy(desc(channel_wallet_transactions.created_at))
      .limit(limit)
      .offset(offset)

    const transactions = await query

    return transactions.map(parseChannelTransaction)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'channel-wallet', action: 'getChannelTransactions' },
      extra: { gameId, userId, type, limit, offset }
    })
    throw new Error('Failed to get channel transactions')
  }
}

/**
 * 管理员调整渠道钱包余额
 */
export async function adjustChannelBalance(
  gameId: string,
  userId: string,
  amountUsd: number,
  reason: string,
  adminUserId: string
): Promise<ChannelWallet> {
  try {
    const wallet = await ensureChannelWallet(gameId, userId)
    const balanceBefore = wallet.balance_usd
    const balanceAfter = balanceBefore + amountUsd

    const result = await db.transaction(async (tx) => {
      const updatedWallet = await tx
        .update(channel_player_wallets)
        .set({
          balance_usd: balanceAfter.toString(),
          updated_at: drizzleSql`CURRENT_TIMESTAMP`,
        })
        .where(
          and(
            eq(channel_player_wallets.game_id, gameId),
            eq(channel_player_wallets.user_id, userId)
          )
        )
        .returning()

      const transactionId = crypto.randomUUID()
      await tx
        .insert(channel_wallet_transactions)
        .values({
          id: transactionId,
          wallet_id: wallet.id,
          game_id: gameId,
          user_id: userId,
          transaction_type: 'adjustment',
          amount_usd: amountUsd.toString(),
          balance_before_usd: balanceBefore.toString(),
          balance_after_usd: balanceAfter.toString(),
          description: reason,
          metadata: { admin_user_id: adminUserId },
        })

      return updatedWallet[0]
    })

    console.log(`[CHANNEL-WALLET] Admin ${adminUserId} adjusted balance for game ${gameId}, user ${userId}: ${amountUsd > 0 ? '+' : ''}$${amountUsd.toFixed(6)}`)
    return parseChannelWallet(result)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'channel-wallet', action: 'adjustChannelBalance' },
      extra: { gameId, userId, amountUsd, adminUserId }
    })
    throw new Error('Failed to adjust channel balance')
  }
}

/**
 * 暂停/激活渠道钱包
 */
export async function setChannelWalletActive(gameId: string, userId: string, isActive: boolean): Promise<ChannelWallet> {
  try {
    const walletResult = await db
      .update(channel_player_wallets)
      .set({
        is_active: isActive,
        updated_at: drizzleSql`CURRENT_TIMESTAMP`,
      })
      .where(
        and(
          eq(channel_player_wallets.game_id, gameId),
          eq(channel_player_wallets.user_id, userId)
        )
      )
      .returning()

    if (walletResult.length === 0) {
      throw new Error('Channel wallet not found')
    }

    console.log(`[CHANNEL-WALLET] Wallet for game ${gameId}, user ${userId} is now ${isActive ? 'active' : 'suspended'}`)
    return parseChannelWallet(walletResult[0])
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'channel-wallet', action: 'setChannelWalletActive' },
      extra: { gameId, userId, isActive }
    })
    throw new Error('Failed to update channel wallet status')
  }
}

// ============================================
// 辅助函数
// ============================================

function parseChannelWallet(row: Record<string, unknown>): ChannelWallet {
  return {
    id: String(row.id),
    game_id: String(row.game_id),
    user_id: String(row.user_id),
    balance_usd: Number(row.balance_usd),
    total_recharged_usd: Number(row.total_recharged_usd),
    total_consumed_usd: Number(row.total_consumed_usd),
    is_active: Boolean(row.is_active),
    max_overdraft_usd: Number(row.max_overdraft_usd ?? 0),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at)
  }
}

function parseChannelTransaction(row: Record<string, unknown>): ChannelWalletTransaction {
  return {
    id: String(row.id),
    wallet_id: String(row.wallet_id),
    game_id: String(row.game_id),
    user_id: String(row.user_id),
    transaction_type: String(row.transaction_type) as ChannelTransactionType,
    amount_usd: Number(row.amount_usd),
    balance_before_usd: Number(row.balance_before_usd),
    balance_after_usd: Number(row.balance_after_usd),
    model_usage_id: row.model_usage_id ? String(row.model_usage_id) : null,
    steam_transaction_id: row.steam_transaction_id ? String(row.steam_transaction_id) : null,
    model_name: row.model_name ? String(row.model_name) : null,
    provider: row.provider ? String(row.provider) : null,
    prompt_tokens: row.prompt_tokens ? Number(row.prompt_tokens) : null,
    completion_tokens: row.completion_tokens ? Number(row.completion_tokens) : null,
    total_tokens: row.total_tokens ? Number(row.total_tokens) : null,
    description: row.description ? String(row.description) : null,
    reference_id: row.reference_id ? String(row.reference_id) : null,
    metadata: row.metadata as Record<string, unknown> | null,
    created_at: String(row.created_at)
  }
}
