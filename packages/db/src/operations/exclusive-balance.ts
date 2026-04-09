/**
 * 专属余额服务模块
 *
 * 用于standalone渠道的游戏专属余额管理
 * 专属余额来自开发者配置的赠金（首次 + 每日），仅能用于该特定游戏
 *
 * ## 余额结构
 * unified_wallet.balance_usd = 通用余额 + SUM(所有专属余额)
 *
 * ## 通用余额来源
 * - PlayKit每日$0.50赠金
 * - 玩家自己充值的金额
 *
 * ## 专属余额来源
 * - 开发者配置的首次登录赠金
 * - 开发者配置的每日登录赠金
 *
 * ## 扣款顺序
 * 1. 先扣专属余额
 * 2. 专属余额不足时，从通用余额扣除
 */

import { db } from "../drizzle"
import { unified_wallet, unified_wallet_exclusive_balances } from "../schema/schema"
import { eq, and, desc, sql as drizzleSql } from "drizzle-orm"
import * as Sentry from "@sentry/nextjs"

/**
 * Drizzle transaction or db context — accepts both `db` and the `tx` callback parameter
 * from `db.transaction()`. Both share `select`, `update`, `insert` via PgDatabase base.
 */
type TxOrDb = Pick<typeof db, 'select' | 'update' | 'insert'>

// ============================================
// 类型定义
// ============================================

export interface ExclusiveBalance {
  id: string
  wallet_id: string
  game_id: string
  balance_usd: number
  created_at: string
  updated_at: string
}

export interface ChargeFromExclusiveResult {
  /** 从专属余额扣除的金额 */
  chargedFromExclusive: number
  /** 还需要从通用余额扣除的金额 */
  remainingToCharge: number
  /** 扣除后的专属余额 */
  newExclusiveBalance: number
}

// ============================================
// 核心功能函数
// ============================================

/**
 * 获取某游戏的专属余额
 */
export async function getExclusiveBalance(
  walletId: string,
  gameId: string,
  txCtx?: TxOrDb
): Promise<number> {
  try {
    const qb = txCtx ?? db
    const [result] = await qb
      .select({ balance_usd: unified_wallet_exclusive_balances.balance_usd })
      .from(unified_wallet_exclusive_balances)
      .where(
        and(
          eq(unified_wallet_exclusive_balances.wallet_id, walletId),
          eq(unified_wallet_exclusive_balances.game_id, gameId)
        )
      )
      .limit(1)

    return result ? Number(result.balance_usd) : 0
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'exclusive-balance', action: 'getExclusiveBalance' },
      extra: { walletId, gameId }
    })
    throw new Error('Failed to get exclusive balance')
  }
}

/**
 * 获取专属余额记录（如果存在）
 */
export async function getExclusiveBalanceRecord(
  walletId: string,
  gameId: string
): Promise<ExclusiveBalance | null> {
  try {
    const [record] = await db
      .select()
      .from(unified_wallet_exclusive_balances)
      .where(
        and(
          eq(unified_wallet_exclusive_balances.wallet_id, walletId),
          eq(unified_wallet_exclusive_balances.game_id, gameId)
        )
      )
      .limit(1)

    return record ? parseExclusiveBalance(record) : null
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'exclusive-balance', action: 'getExclusiveBalanceRecord' },
      extra: { walletId, gameId }
    })
    throw new Error('Failed to get exclusive balance record')
  }
}

/**
 * 获取钱包的所有专属余额
 */
export async function getAllExclusiveBalances(walletId: string): Promise<ExclusiveBalance[]> {
  try {
    const records = await db
      .select()
      .from(unified_wallet_exclusive_balances)
      .where(eq(unified_wallet_exclusive_balances.wallet_id, walletId))
      .orderBy(desc(unified_wallet_exclusive_balances.created_at))

    return records.map(parseExclusiveBalance)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'exclusive-balance', action: 'getAllExclusiveBalances' },
      extra: { walletId }
    })
    throw new Error('Failed to get all exclusive balances')
  }
}

/**
 * 获取所有专属余额的总和
 */
export async function getTotalExclusiveBalance(walletId: string): Promise<number> {
  try {
    const [result] = await db
      .select({
        total: drizzleSql<string>`COALESCE(SUM(${unified_wallet_exclusive_balances.balance_usd}), 0)`
      })
      .from(unified_wallet_exclusive_balances)
      .where(eq(unified_wallet_exclusive_balances.wallet_id, walletId))

    return Number(result.total)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'exclusive-balance', action: 'getTotalExclusiveBalance' },
      extra: { walletId }
    })
    throw new Error('Failed to get total exclusive balance')
  }
}

/**
 * 获取通用余额
 * 通用余额 = 钱包总余额 - 所有专属余额之和
 */
export async function getGeneralBalance(walletId: string, txCtx?: TxOrDb): Promise<number> {
  try {
    const qb = txCtx ?? db
    const [result] = await qb
      .select({
        total_balance: unified_wallet.balance_usd,
        exclusive_total: drizzleSql<string>`COALESCE(SUM(${unified_wallet_exclusive_balances.balance_usd}), 0)`
      })
      .from(unified_wallet)
      .leftJoin(
        unified_wallet_exclusive_balances,
        eq(unified_wallet_exclusive_balances.wallet_id, unified_wallet.id)
      )
      .where(eq(unified_wallet.id, walletId))
      .groupBy(unified_wallet.id, unified_wallet.balance_usd)

    if (!result) {
      return 0
    }

    const totalBalance = Number(result.total_balance)
    const exclusiveTotal = Number(result.exclusive_total)
    return Math.max(0, totalBalance - exclusiveTotal)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'exclusive-balance', action: 'getGeneralBalance' },
      extra: { walletId }
    })
    throw new Error('Failed to get general balance')
  }
}

/**
 * 增加专属余额（赠金充值时调用）
 * 同时会增加 unified_wallet 的总余额
 */
export async function addExclusiveBalance(
  walletId: string,
  gameId: string,
  amountUsd: number,
  options?: {
    /** 用于记录交易的原因 */
    bonusType?: 'welcome' | 'daily'
  }
): Promise<ExclusiveBalance> {
  try {
    return await db.transaction(async (tx) => {
      // 1. 增加 unified_wallet 总余额
      await tx
        .update(unified_wallet)
        .set({
          balance_usd: drizzleSql`${unified_wallet.balance_usd} + ${amountUsd.toString()}`,
          total_recharged_usd: drizzleSql`${unified_wallet.total_recharged_usd} + ${amountUsd.toString()}`,
          updated_at: drizzleSql`CURRENT_TIMESTAMP`
        })
        .where(eq(unified_wallet.id, walletId))

      // 2. 增加或创建专属余额记录
      const existing = await tx
        .select()
        .from(unified_wallet_exclusive_balances)
        .where(
          and(
            eq(unified_wallet_exclusive_balances.wallet_id, walletId),
            eq(unified_wallet_exclusive_balances.game_id, gameId)
          )
        )
        .limit(1)

      let result: ExclusiveBalance

      if (existing.length > 0) {
        // 更新现有记录
        const [updated] = await tx
          .update(unified_wallet_exclusive_balances)
          .set({
            balance_usd: drizzleSql`${unified_wallet_exclusive_balances.balance_usd} + ${amountUsd.toString()}`,
            updated_at: drizzleSql`CURRENT_TIMESTAMP`
          })
          .where(
            and(
              eq(unified_wallet_exclusive_balances.wallet_id, walletId),
              eq(unified_wallet_exclusive_balances.game_id, gameId)
            )
          )
          .returning()

        result = parseExclusiveBalance(updated)
      } else {
        // 创建新记录
        const id = crypto.randomUUID()
        const [created] = await tx
          .insert(unified_wallet_exclusive_balances)
          .values({
            id,
            wallet_id: walletId,
            game_id: gameId,
            balance_usd: amountUsd.toString()
          })
          .returning()

        result = parseExclusiveBalance(created)
      }

      console.log(
        `[EXCLUSIVE-BALANCE] Added $${amountUsd.toFixed(8)} exclusive balance ` +
        `for wallet ${walletId}, game ${gameId}` +
        (options?.bonusType ? ` (${options.bonusType} bonus)` : '')
      )

      return result
    })
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'exclusive-balance', action: 'addExclusiveBalance' },
      extra: { walletId, gameId, amountUsd }
    })
    throw new Error('Failed to add exclusive balance')
  }
}

/**
 * 从专属余额扣除（AI调用扣费时调用）
 * 仅扣除专属余额部分，返回还需要从通用余额扣除的金额
 *
 * 注意：此函数不会自动扣除通用余额，调用方需要处理 remainingToCharge
 */
export async function chargeExclusiveBalance(
  walletId: string,
  gameId: string,
  amountUsd: number,
  txCtx?: TxOrDb
): Promise<ChargeFromExclusiveResult> {
  try {
    const qb = txCtx ?? db
    const currentExclusive = await getExclusiveBalance(walletId, gameId, qb)

    if (currentExclusive <= 0) {
      // 没有专属余额，全部从通用余额扣除
      return {
        chargedFromExclusive: 0,
        remainingToCharge: amountUsd,
        newExclusiveBalance: 0
      }
    }

    // 计算从专属余额扣除的金额
    const chargeFromExclusive = Math.min(currentExclusive, amountUsd)
    const remaining = amountUsd - chargeFromExclusive
    const newExclusive = currentExclusive - chargeFromExclusive

    // 更新专属余额
    await qb
      .update(unified_wallet_exclusive_balances)
      .set({
        balance_usd: newExclusive.toString(),
        updated_at: drizzleSql`CURRENT_TIMESTAMP`
      })
      .where(
        and(
          eq(unified_wallet_exclusive_balances.wallet_id, walletId),
          eq(unified_wallet_exclusive_balances.game_id, gameId)
        )
      )

    console.log(
      `[EXCLUSIVE-BALANCE] Charged $${chargeFromExclusive.toFixed(8)} from exclusive balance ` +
      `for wallet ${walletId}, game ${gameId}. ` +
      `Remaining to charge from general: $${remaining.toFixed(8)}`
    )

    return {
      chargedFromExclusive: chargeFromExclusive,
      remainingToCharge: remaining,
      newExclusiveBalance: newExclusive
    }
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'exclusive-balance', action: 'chargeExclusiveBalance' },
      extra: { walletId, gameId, amountUsd }
    })
    throw new Error('Failed to charge exclusive balance')
  }
}

/**
 * 检查专属余额 + 通用余额是否足够
 */
export async function checkBalanceWithExclusive(
  walletId: string,
  gameId: string,
  requiredUsd: number
): Promise<{
  sufficient: boolean
  exclusiveBalance: number
  generalBalance: number
  totalAvailable: number
}> {
  try {
    const exclusiveBalance = await getExclusiveBalance(walletId, gameId)
    const generalBalance = await getGeneralBalance(walletId)
    const totalAvailable = exclusiveBalance + generalBalance

    return {
      sufficient: totalAvailable >= requiredUsd,
      exclusiveBalance,
      generalBalance,
      totalAvailable
    }
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'exclusive-balance', action: 'checkBalanceWithExclusive' },
      extra: { walletId, gameId, requiredUsd }
    })
    throw new Error('Failed to check balance with exclusive')
  }
}

/**
 * 获取钱包的完整余额信息
 */
export async function getWalletBalanceBreakdown(walletId: string): Promise<{
  totalBalance: number
  generalBalance: number
  exclusiveBalances: Array<{ gameId: string; balance: number }>
  totalExclusive: number
}> {
  try {
    // 获取钱包总余额
    const [wallet] = await db
      .select({ balance_usd: unified_wallet.balance_usd })
      .from(unified_wallet)
      .where(eq(unified_wallet.id, walletId))
      .limit(1)

    if (!wallet) {
      return {
        totalBalance: 0,
        generalBalance: 0,
        exclusiveBalances: [],
        totalExclusive: 0
      }
    }

    const totalBalance = Number(wallet.balance_usd)

    // 获取所有专属余额
    const exclusiveRecords = await db
      .select({
        game_id: unified_wallet_exclusive_balances.game_id,
        balance_usd: unified_wallet_exclusive_balances.balance_usd
      })
      .from(unified_wallet_exclusive_balances)
      .where(
        and(
          eq(unified_wallet_exclusive_balances.wallet_id, walletId),
          drizzleSql`${unified_wallet_exclusive_balances.balance_usd} > 0`
        )
      )
      .orderBy(desc(unified_wallet_exclusive_balances.balance_usd))

    const exclusiveBalances = exclusiveRecords.map(r => ({
      gameId: String(r.game_id),
      balance: Number(r.balance_usd)
    }))

    const totalExclusive = exclusiveBalances.reduce((sum, e) => sum + e.balance, 0)
    const generalBalance = Math.max(0, totalBalance - totalExclusive)

    return {
      totalBalance,
      generalBalance,
      exclusiveBalances,
      totalExclusive
    }
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'exclusive-balance', action: 'getWalletBalanceBreakdown' },
      extra: { walletId }
    })
    throw new Error('Failed to get wallet balance breakdown')
  }
}

// ============================================
// 辅助函数
// ============================================

function parseExclusiveBalance(row: Record<string, unknown>): ExclusiveBalance {
  return {
    id: String(row.id),
    wallet_id: String(row.wallet_id),
    game_id: String(row.game_id),
    balance_usd: Number(row.balance_usd),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at)
  }
}
