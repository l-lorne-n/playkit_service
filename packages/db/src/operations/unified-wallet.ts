/**
 * 统一钱包服务模块
 *
 * 合并开发者钱包和玩家钱包，使用USD计价
 *
 * ## 精度设计
 * - 数据库: numeric(16,8) - 8位小数精度
 * - API传输: 使用字符串避免JS精度丢失
 * - 前端显示: 2-6位小数（根据场景）
 * - 关键计算: 在SQL层完成，避免JS浮点精度问题
 *
 * ## 汇率常量
 * - CNY_TO_USD_RATE = 1/7 ≈ 0.142857
 * - CREDITS_TO_USD_RATE = 1/10/7 ≈ 0.014286
 *
 * ## 精度安全说明
 * JavaScript Number 安全整数范围: ±9007199254740991 (约15位)
 * 对于金额 $0.00000001 到 $99999999.99999999 范围内的计算是安全的
 */

import { db } from "../drizzle"
import { unified_wallet, unified_transactions } from "../schema/schema"
import { eq, and, or, desc, sql as drizzleSql, count } from "drizzle-orm"
import * as Sentry from "@sentry/nextjs"
import { withDbRetry } from "./utils"

// ============================================
// 汇率常量
// ============================================

/** USD到CNY显示汇率（仅用于前端显示） */
export const USD_TO_CNY_DISPLAY_RATE = 7.0

/** CNY到USD汇率 */
export const CNY_TO_USD_RATE = 1 / 7  // 0.142857

/** Credits到CNY汇率 */
export const CREDITS_TO_CNY_RATE = 1 / 10  // 0.1

/** Credits到USD汇率 */
export const CREDITS_TO_USD_RATE = CREDITS_TO_CNY_RATE * CNY_TO_USD_RATE  // 0.014286

// ============================================
// 类型定义
// ============================================

export interface UnifiedWallet {
  id: string
  user_id: string  // @deprecated - use owner_id for lookups
  owner_id: string  // Organization ID (org_xxx) or user ID (user_xxx)
  balance_usd: number
  total_recharged_usd: number
  total_consumed_usd: number
  is_active: boolean
  migrated_from_developer_cny: number | null
  migrated_from_player_credits: number | null
  migration_timestamp: string | null
  last_daily_refresh: string | null
  created_at: string
  updated_at: string
  max_overdraft_usd: number  // Maximum allowed negative balance (default: $10)
  is_ai_blocked: boolean     // Whether AI access is blocked due to insufficient balance
}

// PlayKit 每日赠送常量（通用余额，不具有 exclusive 属性）
export const DAILY_GIFT_USD = 0.5
export const DAILY_GIFT_THRESHOLD = 0.5

// 超支额度常量
/** 玩家钱包最大超支额度（固定） */
export const PLAYER_MAX_OVERDRAFT_USD = 1.0
/** 开发者/组织钱包默认最大超支额度（可配置） */
export const DEFAULT_DEVELOPER_OVERDRAFT_USD = 10.0

// 注意：NEW_USER_BONUS_USD 已移除
// 首次登录赠金现在由 game-bonus.ts 管理，每个游戏独立配置

export interface UnifiedTransaction {
  id: string
  wallet_id: string
  user_id: string
  transaction_type: TransactionType
  amount_usd: number
  balance_before_usd: number
  balance_after_usd: number
  game_id: string | null
  model_usage_id: string | null
  payment_method: string | null
  payment_id: string | null
  payment_intent: string | null
  stripe_currency: string | null
  stripe_amount: number | null
  model_name: string | null
  provider: string | null
  prompt_tokens: number | null
  completion_tokens: number | null
  total_tokens: number | null
  description: string | null
  metadata: Record<string, unknown> | null
  created_at: string
}

export type TransactionType =
  | 'recharge'      // 充值
  | 'consumption'   // API调用消费
  | 'refund'        // 退款
  | 'migration'     // 迁移转入
  | 'adjustment'    // 管理员调整
  | 'gift'          // 礼品领取
  | 'daily_bonus'   // 每日奖励

export interface RechargeOptions {
  paymentMethod: string
  paymentId?: string
  paymentIntent?: string
  stripeCurrency?: string
  stripeAmount?: number
  description?: string
  metadata?: Record<string, unknown>
}

export interface ChargeOptions {
  gameId?: string | null  // Optional - if null/empty, transaction won't be linked to a game
  modelUsageId?: string  // Optional - only provide if referring to an actual model_usage record
  modelName: string
  provider: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  description?: string
  /**
   * 如果为 true，先从该游戏的专属余额扣除，不足部分从通用余额扣除
   * 仅对 standalone 渠道有效，且需要有效的 gameId
   */
  useExclusiveFirst?: boolean
  /**
   * 是否在开发者上下文中（如使用 developer token）
   * 影响允许的超支额度：开发者上下文使用可配置额度，玩家使用固定 $1
   */
  isDeveloperContext?: boolean
}

export interface ChargeResult {
  success: boolean
  newBalance: number
  transactionId?: string
  error?: string
  /** 从专属余额扣除的金额（仅 useExclusiveFirst=true 时有值） */
  exclusiveCharged?: number
  /** 从通用余额扣除的金额（仅 useExclusiveFirst=true 时有值） */
  generalCharged?: number
}

/** 余额不足错误 — 用于事务内抛出以触发自动回滚 */
class InsufficientBalanceError extends Error {
  constructor(message: string, public readonly currentBalance: number) {
    super(message)
    this.name = 'InsufficientBalanceError'
  }
}

// ============================================
// 核心功能函数
// ============================================

/**
 * 获取或创建钱包
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 */
export async function ensureWallet(ownerId: string): Promise<UnifiedWallet> {
  try {
    // 尝试获取现有钱包 (by owner_id)
    const existing = await db
      .select()
      .from(unified_wallet)
      .where(eq(unified_wallet.owner_id, ownerId))
      .limit(1)

    if (existing.length > 0) {
      return parseWallet(existing[0])
    }

    // 创建新钱包。onConflictDoNothing 让并发创建（如 promotion 端点与
    // Clerk user.updated webhook 几乎同时调用）安全收敛——撞到 user_id /
    // owner_id 唯一约束时不抛错，而是回查已存在的行。
    const id = crypto.randomUUID()
    const [wallet] = await db
      .insert(unified_wallet)
      .values({
        id,
        user_id: ownerId,
        owner_id: ownerId,
        balance_usd: '0'
      })
      .onConflictDoNothing()
      .returning()

    if (wallet) {
      console.log(`[WALLET] Created new wallet for owner ${ownerId}`)
      return parseWallet(wallet)
    }

    // 并发竞争中由另一路径插入了同一所有者的钱包，回查返回。
    const [raced] = await db
      .select()
      .from(unified_wallet)
      .where(eq(unified_wallet.owner_id, ownerId))
      .limit(1)
    return parseWallet(raced)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'unified-wallet', action: 'ensureWallet' },
      extra: { ownerId }
    })
    throw new Error('Failed to ensure wallet')
  }
}

/**
 * 获取钱包
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 */
export async function getWallet(ownerId: string): Promise<UnifiedWallet | null> {
  try {
    const result = await withDbRetry(() =>
      db
        .select()
        .from(unified_wallet)
        .where(eq(unified_wallet.owner_id, ownerId))
        .limit(1)
    ) as any[]
    const wallet = result[0]

    if (!wallet) {
      return null
    }

    return parseWallet(wallet)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'unified-wallet', action: 'getWallet' },
      extra: { ownerId }
    })
    throw new Error('Failed to get wallet')
  }
}

/**
 * 检查余额是否足够
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 * @param requiredUsd - Required amount in USD
 */
export async function checkBalance(ownerId: string, requiredUsd: number): Promise<boolean> {
  const wallet = await getWallet(ownerId)
  if (!wallet) return false
  return wallet.balance_usd >= requiredUsd
}

/**
 * 充值钱包
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 * @param amountUsd - Amount to recharge in USD
 * @param options - Recharge options
 */
export async function rechargeWallet(
  ownerId: string,
  amountUsd: number,
  options: RechargeOptions
): Promise<UnifiedWallet> {
  const {
    paymentMethod,
    paymentId,
    paymentIntent,
    stripeCurrency,
    stripeAmount,
    description,
    metadata
  } = options

  // 金额必须是有限正数：NaN/Infinity 会把余额写成非法值，负数会变成扣款
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    throw new Error(`Invalid recharge amount: ${amountUsd}`)
  }

  try {
    const wallet = await ensureWallet(ownerId)

    // 开始事务
    const result = await db.transaction(async (tx) => {
      // 相对增量更新：并发充值/扣费时不会基于过期余额互相覆盖
      const [updated] = await tx
        .update(unified_wallet)
        .set({
          balance_usd: drizzleSql`${unified_wallet.balance_usd} + ${amountUsd.toString()}`,
          total_recharged_usd: drizzleSql`${unified_wallet.total_recharged_usd} + ${amountUsd.toString()}`,
          updated_at: drizzleSql`CURRENT_TIMESTAMP`
        })
        .where(eq(unified_wallet.owner_id, ownerId))
        .returning()

      const balanceAfter = parseFloat(updated.balance_usd)
      const balanceBefore = balanceAfter - amountUsd

      // 记录交易
      const transactionId = crypto.randomUUID()
      await tx
        .insert(unified_transactions)
        .values({
          id: transactionId,
          wallet_id: wallet.id,
          user_id: ownerId,
          owner_id: ownerId,
          transaction_type: 'recharge',
          amount_usd: amountUsd.toString(),
          balance_before_usd: balanceBefore.toString(),
          balance_after_usd: balanceAfter.toString(),
          payment_method: paymentMethod,
          payment_id: paymentId || null,
          payment_intent: paymentIntent || null,
          stripe_currency: stripeCurrency || null,
          stripe_amount: stripeAmount?.toString() || null,
          description: description || 'Wallet recharge',
          metadata: metadata || null
        })

      return updated
    })

    console.log(`[WALLET] Recharged $${amountUsd.toFixed(8)} for owner ${ownerId}. New balance: $${parseFloat(result.balance_usd).toFixed(8)}`)
    return parseWallet(result)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'unified-wallet', action: 'rechargeWallet' },
      extra: { ownerId, amountUsd, paymentMethod }
    })
    throw new Error('Failed to recharge wallet')
  }
}

/**
 * 判断钱包允许的最大超支额度
 *
 * 规则：
 * - 组织钱包 (org_xxx): 使用 wallet.max_overdraft_usd（可配置，默认 $10）
 * - 开发者用户: 使用 wallet.max_overdraft_usd（可配置，默认 $10）
 * - 玩家用户: 固定 $1（不可配置）
 *
 * @param ownerId - 钱包所有者 ID
 * @param wallet - 钱包对象（包含 max_overdraft_usd 配置）
 * @param isDeveloperContext - 是否在开发者上下文中（如使用 developer token）
 * @returns 允许的最大超支额度（正数，表示可以欠多少）
 */
export function getAllowedOverdraft(
  ownerId: string,
  wallet: UnifiedWallet,
  isDeveloperContext: boolean = false
): number {
  // 1. 组织钱包 - 使用可配置额度
  if (ownerId.startsWith('org_')) {
    return wallet.max_overdraft_usd
  }

  // 2. 开发者上下文（使用 developer token）- 使用可配置额度
  if (isDeveloperContext) {
    return wallet.max_overdraft_usd
  }

  // 3. 普通玩家 - 固定 $1
  return PLAYER_MAX_OVERDRAFT_USD
}

/**
 * 检查扣款是否会超出允许的超支额度
 *
 * @param currentBalance - 当前余额
 * @param chargeAmount - 要扣除的金额
 * @param allowedOverdraft - 允许的超支额度
 * @returns true 如果扣款在允许范围内
 */
export function isChargeWithinOverdraftLimit(
  currentBalance: number,
  chargeAmount: number,
  allowedOverdraft: number
): boolean {
  const balanceAfter = currentBalance - chargeAmount
  // 允许余额为负，但不能超过 -allowedOverdraft
  return balanceAfter >= -allowedOverdraft
}

/**
 * 消费扣款（用于API调用）
 *
 * ## 扣款顺序（当 useExclusiveFirst=true 时）
 * 1. 先从该游戏的专属余额扣除
 * 2. 专属余额不足的部分，从通用余额扣除
 *
 * ## 超支规则
 * - 组织钱包 (org_xxx): 允许超支到 -max_overdraft_usd（可配置，默认 -$10）
 * - 开发者上下文: 允许超支到 -max_overdraft_usd（可配置，默认 -$10）
 * - 玩家钱包: 允许超支到 -$1（固定）
 *
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx) who pays
 * @param amountUsd - Amount to charge in USD
 * @param options - Charge options including game and model info
 */
export async function chargeWallet(
  ownerId: string,
  amountUsd: number,
  options: ChargeOptions
): Promise<ChargeResult> {
  const {
    gameId,
    modelUsageId,
    modelName,
    provider,
    promptTokens,
    completionTokens,
    totalTokens,
    description,
    useExclusiveFirst = false,
    isDeveloperContext = false
  } = options

  // 金额必须是有限正数：NaN/Infinity 会损坏余额，负数会变成凭空充值
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    return { success: false, newBalance: 0, error: `Invalid charge amount: ${amountUsd}` }
  }

  try {
    const wallet = await getWallet(ownerId)
    if (!wallet) {
      return { success: false, newBalance: 0, error: 'Wallet not found' }
    }

    if (!wallet.is_active) {
      return { success: false, newBalance: wallet.balance_usd, error: 'Wallet is suspended' }
    }

    const balanceBefore = wallet.balance_usd

    // 计算允许的超支额度
    const allowedOverdraft = getAllowedOverdraft(ownerId, wallet, isDeveloperContext)

    // 不使用专属余额时，先做快速检查（避免开事务的开销）
    if (!(useExclusiveFirst && gameId)) {
      if (!isChargeWithinOverdraftLimit(balanceBefore, amountUsd, allowedOverdraft)) {
        return {
          success: false,
          newBalance: balanceBefore,
          error: `Insufficient balance. Required: $${amountUsd.toFixed(6)}, Available: $${balanceBefore.toFixed(6)}, Overdraft limit: $${allowedOverdraft.toFixed(2)}`
        }
      }
    }

    // 所有余额修改（包括专属余额扣除）在同一事务内完成
    const result = await db.transaction(async (tx) => {
      let exclusiveCharged = 0
      let generalCharged = amountUsd

      if (useExclusiveFirst && gameId) {
        // 动态导入避免循环依赖
        const { chargeExclusiveBalance, getGeneralBalance } = await import('./exclusive-balance')

        // 在事务内查询和扣除专属余额
        const generalBalance = await getGeneralBalance(wallet.id, tx)
        const exclusiveResult = await chargeExclusiveBalance(wallet.id, gameId, amountUsd, tx)

        exclusiveCharged = exclusiveResult.chargedFromExclusive
        generalCharged = exclusiveResult.remainingToCharge

        // 检查通用余额是否足够覆盖剩余部分（考虑超支额度）
        const effectiveAvailable = generalBalance + allowedOverdraft
        if (generalCharged > effectiveAvailable) {
          // 事务内抛异常 → 自动回滚专属余额扣除，无需手动 rollback
          throw new InsufficientBalanceError(
            `Insufficient balance. Required: $${amountUsd.toFixed(6)}, Available: $${(generalBalance + exclusiveResult.chargedFromExclusive).toFixed(6)} (exclusive: $${exclusiveResult.chargedFromExclusive.toFixed(6)}, general: $${generalBalance.toFixed(6)}, overdraft limit: $${allowedOverdraft.toFixed(2)})`,
            balanceBefore
          )
        }
      }

      // 相对增量 + 条件更新：余额检查与扣款在同一条语句内原子完成，
      // 并发请求不会基于过期余额互相覆盖，也无法绕过超支额度
      const [updated] = await tx
        .update(unified_wallet)
        .set({
          balance_usd: drizzleSql`${unified_wallet.balance_usd} - ${amountUsd.toString()}`,
          total_consumed_usd: drizzleSql`${unified_wallet.total_consumed_usd} + ${amountUsd.toString()}`,
          updated_at: drizzleSql`CURRENT_TIMESTAMP`
        })
        .where(and(
          eq(unified_wallet.owner_id, ownerId),
          drizzleSql`${unified_wallet.balance_usd} - ${amountUsd.toString()} >= ${(-allowedOverdraft).toString()}`
        ))
        .returning()

      if (!updated) {
        throw new InsufficientBalanceError(
          `Insufficient balance. Required: $${amountUsd.toFixed(6)}, Available: $${balanceBefore.toFixed(6)}, Overdraft limit: $${allowedOverdraft.toFixed(2)}`,
          balanceBefore
        )
      }

      const balanceAfter = parseFloat(updated.balance_usd)
      const txBalanceBefore = balanceAfter + amountUsd

      // 记录交易
      const transactionId = crypto.randomUUID()
      const txMetadata = useExclusiveFirst ? {
        exclusive_game_id: gameId,
        exclusive_charged_usd: exclusiveCharged,
        general_charged_usd: generalCharged
      } : null

      await tx
        .insert(unified_transactions)
        .values({
          id: transactionId,
          wallet_id: wallet.id,
          user_id: ownerId,
          owner_id: ownerId,
          transaction_type: 'consumption',
          amount_usd: (-amountUsd).toString(),
          balance_before_usd: txBalanceBefore.toString(),
          balance_after_usd: balanceAfter.toString(),
          game_id: gameId || null,
          model_usage_id: modelUsageId || null,
          model_name: modelName,
          provider: provider,
          prompt_tokens: promptTokens,
          completion_tokens: completionTokens,
          total_tokens: totalTokens,
          description: description || `API call: ${modelName}`,
          metadata: txMetadata
        })

      return { updated, transactionId, exclusiveCharged, generalCharged, balanceAfter }
    })

    if (useExclusiveFirst) {
      console.log(
        `[WALLET] Charged $${amountUsd.toFixed(6)} from owner ${ownerId} ` +
        `(exclusive: $${result.exclusiveCharged.toFixed(6)}, general: $${result.generalCharged.toFixed(6)}). ` +
        `New balance: $${result.balanceAfter.toFixed(6)}`
      )
    } else {
      console.log(`[WALLET] Charged $${amountUsd.toFixed(6)} from owner ${ownerId}. New balance: $${result.balanceAfter.toFixed(6)}`)
    }

    return {
      success: true,
      newBalance: parseFloat(result.updated.balance_usd),
      transactionId: result.transactionId,
      exclusiveCharged: useExclusiveFirst ? result.exclusiveCharged : undefined,
      generalCharged: useExclusiveFirst ? result.generalCharged : undefined
    }
  } catch (error) {
    // InsufficientBalanceError 是预期的业务错误，不上报 Sentry
    if (error instanceof InsufficientBalanceError) {
      return {
        success: false,
        newBalance: error.currentBalance,
        error: error.message
      }
    }
    Sentry.captureException(error, {
      tags: { module: 'unified-wallet', action: 'chargeWallet' },
      extra: { ownerId, amountUsd, gameId, modelName, useExclusiveFirst }
    })
    return {
      success: false,
      newBalance: 0,
      error: error instanceof Error ? error.message : 'Failed to charge wallet'
    }
  }
}

/**
 * 获取交易记录
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 * @param options - Query options
 */
export async function getTransactions(
  ownerId: string,
  options?: {
    type?: TransactionType
    gameId?: string
    limit?: number
    offset?: number
  }
): Promise<UnifiedTransaction[]> {
  const { type, gameId, limit = 50, offset = 0 } = options || {}

  try {
    let query = db
      .select()
      .from(unified_transactions)
      .where(eq(unified_transactions.owner_id, ownerId))
      .orderBy(desc(unified_transactions.created_at))
      .limit(limit)
      .offset(offset)

    // Build dynamic WHERE conditions
    const conditions = [eq(unified_transactions.owner_id, ownerId)]

    if (type) {
      conditions.push(eq(unified_transactions.transaction_type, type))
    }

    if (gameId) {
      conditions.push(eq(unified_transactions.game_id, gameId))
    }

    // Apply conditions if we have more than just owner_id
    if (conditions.length > 1) {
      query = db
        .select()
        .from(unified_transactions)
        .where(and(...conditions))
        .orderBy(desc(unified_transactions.created_at))
        .limit(limit)
        .offset(offset)
    }

    const transactions = await query

    return transactions.map(parseTransaction)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'unified-wallet', action: 'getTransactions' },
      extra: { ownerId, type, limit, offset }
    })
    throw new Error('Failed to get transactions')
  }
}

/**
 * 获取充值记录
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 */
export async function getRechargeRecords(
  ownerId: string,
  limit: number = 50,
  offset: number = 0
): Promise<UnifiedTransaction[]> {
  return getTransactions(ownerId, { type: 'recharge', limit, offset })
}

/**
 * 获取消费记录
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 */
export async function getConsumptionRecords(
  ownerId: string,
  gameId?: string,
  limit: number = 50,
  offset: number = 0
): Promise<UnifiedTransaction[]> {
  return getTransactions(ownerId, { type: 'consumption', gameId, limit, offset })
}

/**
 * 管理员调整余额
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 * @param amountUsd - Amount to adjust (positive or negative)
 * @param reason - Reason for adjustment
 * @param adminUserId - Admin user ID performing the adjustment
 */
export async function adjustBalance(
  ownerId: string,
  amountUsd: number,
  reason: string,
  adminUserId: string
): Promise<UnifiedWallet> {
  try {
    const wallet = await ensureWallet(ownerId)
    const balanceBefore = wallet.balance_usd
    const balanceAfter = balanceBefore + amountUsd

    if (balanceAfter < 0) {
      throw new Error('Adjustment would result in negative balance')
    }

    const result = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(unified_wallet)
        .set({
          balance_usd: balanceAfter.toString(),
          updated_at: drizzleSql`CURRENT_TIMESTAMP`
        })
        .where(eq(unified_wallet.owner_id, ownerId))
        .returning()

      const transactionId = crypto.randomUUID()
      await tx
        .insert(unified_transactions)
        .values({
          id: transactionId,
          wallet_id: wallet.id,
          user_id: ownerId,
          owner_id: ownerId,
          transaction_type: 'adjustment',
          amount_usd: amountUsd.toString(),
          balance_before_usd: balanceBefore.toString(),
          balance_after_usd: balanceAfter.toString(),
          payment_method: 'admin',
          description: reason,
          metadata: { admin_user_id: adminUserId }
        })

      return updated
    })

    console.log(`[WALLET] Admin ${adminUserId} adjusted balance for owner ${ownerId}: ${amountUsd > 0 ? '+' : ''}$${amountUsd.toFixed(6)}`)
    return parseWallet(result)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'unified-wallet', action: 'adjustBalance' },
      extra: { ownerId, amountUsd, adminUserId }
    })
    throw new Error('Failed to adjust balance')
  }
}

/**
 * 更新透支额度
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 * @param maxOverdraftUsd - New max overdraft amount in USD
 */
export async function updateMaxOverdraft(ownerId: string, maxOverdraftUsd: number): Promise<UnifiedWallet> {
  try {
    if (maxOverdraftUsd < 0) {
      throw new Error('Max overdraft cannot be negative')
    }

    const [wallet] = await db
      .update(unified_wallet)
      .set({
        max_overdraft_usd: maxOverdraftUsd.toString(),
        updated_at: drizzleSql`CURRENT_TIMESTAMP`
      })
      .where(eq(unified_wallet.owner_id, ownerId))
      .returning()

    if (!wallet) {
      throw new Error('Wallet not found')
    }

    console.log(`[WALLET] Updated max overdraft for owner ${ownerId} to $${maxOverdraftUsd}`)
    return parseWallet(wallet)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'unified-wallet', action: 'updateMaxOverdraft' },
      extra: { ownerId, maxOverdraftUsd }
    })
    throw new Error('Failed to update max overdraft')
  }
}

/**
 * 暂停/激活钱包
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 * @param isActive - Whether to activate or suspend the wallet
 */
export async function setWalletActive(ownerId: string, isActive: boolean): Promise<UnifiedWallet> {
  try {
    const [wallet] = await db
      .update(unified_wallet)
      .set({
        is_active: isActive,
        updated_at: drizzleSql`CURRENT_TIMESTAMP`
      })
      .where(eq(unified_wallet.owner_id, ownerId))
      .returning()

    if (!wallet) {
      throw new Error('Wallet not found')
    }

    console.log(`[WALLET] Wallet for owner ${ownerId} is now ${isActive ? 'active' : 'suspended'}`)
    return parseWallet(wallet)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'unified-wallet', action: 'setWalletActive' },
      extra: { ownerId, isActive }
    })
    throw new Error('Failed to update wallet status')
  }
}

/**
 * 获取钱包统计信息
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 */
export async function getWalletStats(ownerId: string): Promise<{
  balance: number
  totalRecharged: number
  totalConsumed: number
  transactionCount: number
  lastTransaction: UnifiedTransaction | null
}> {
  try {
    const wallet = await getWallet(ownerId)
    if (!wallet) {
      return {
        balance: 0,
        totalRecharged: 0,
        totalConsumed: 0,
        transactionCount: 0,
        lastTransaction: null
      }
    }

    const [countResult] = await db
      .select({ count: count() })
      .from(unified_transactions)
      .where(eq(unified_transactions.owner_id, ownerId))

    const [lastTx] = await db
      .select()
      .from(unified_transactions)
      .where(eq(unified_transactions.owner_id, ownerId))
      .orderBy(desc(unified_transactions.created_at))
      .limit(1)

    return {
      balance: wallet.balance_usd,
      totalRecharged: wallet.total_recharged_usd,
      totalConsumed: wallet.total_consumed_usd,
      transactionCount: Number(countResult.count),
      lastTransaction: lastTx ? parseTransaction(lastTx) : null
    }
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'unified-wallet', action: 'getWalletStats' },
      extra: { ownerId }
    })
    throw new Error('Failed to get wallet stats')
  }
}

/**
 * 每日刷新 - 余额 < 0.5 USD 时赠送 0.5 USD
 * 规则：每天最多触发一次，仅当余额低于阈值时才赠送
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 */
export async function refreshDailyCredits(ownerId: string): Promise<{
  refreshed: boolean;
  message: string;
  balanceBefore: number;
  balanceAfter: number;
}> {
  try {
    const wallet = await getWallet(ownerId)
    if (!wallet) {
      return { refreshed: false, message: 'Wallet not found', balanceBefore: 0, balanceAfter: 0 }
    }

    const today = new Date().toISOString().split('T')[0]
    const lastRefresh = wallet.last_daily_refresh?.split('T')[0]
    const currentBalance = wallet.balance_usd

    // 今天已刷新过，跳过
    if (lastRefresh === today) {
      return { refreshed: false, message: 'Already refreshed today', balanceBefore: currentBalance, balanceAfter: currentBalance }
    }

    // 余额 >= 0.5 USD，不赠送，只更新刷新日期
    if (currentBalance >= DAILY_GIFT_THRESHOLD) {
      await db
        .update(unified_wallet)
        .set({ last_daily_refresh: today })
        .where(eq(unified_wallet.owner_id, ownerId))

      return { refreshed: false, message: 'Balance above threshold', balanceBefore: currentBalance, balanceAfter: currentBalance }
    }

    // 余额 < 0.5 USD，赠送 0.5 USD
    await rechargeWallet(ownerId, DAILY_GIFT_USD, {
      paymentMethod: 'daily_bonus',
      description: 'Daily free credits',
      metadata: {
        triggered_at: today,
        balance_before_gift: currentBalance
      }
    })

    // 更新刷新日期
    await db
      .update(unified_wallet)
      .set({ last_daily_refresh: today })
      .where(eq(unified_wallet.owner_id, ownerId))

    const balanceAfter = currentBalance + DAILY_GIFT_USD
    console.log(`[WALLET] Daily bonus $${DAILY_GIFT_USD} granted to owner ${ownerId}`)
    return { refreshed: true, message: 'Daily bonus granted', balanceBefore: currentBalance, balanceAfter }
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'unified-wallet', action: 'refreshDailyCredits' },
      extra: { ownerId }
    })
    // 不抛出错误，每日刷新失败不应阻止其他操作
    console.error(`[WALLET] Failed to refresh daily credits for owner ${ownerId}:`, error)
    return { refreshed: false, message: 'Error refreshing credits', balanceBefore: 0, balanceAfter: 0 }
  }
}

/**
 * @deprecated 已移除。首次登录赠金现在由 game-bonus.ts 管理，每个游戏独立配置。
 *
 * 使用方法：
 * import { checkAndGrantWelcomeBonus } from './game-bonus'
 * await checkAndGrantWelcomeBonus(userId, gameId, isStandalone)
 */
// ensureNewUserBonus 函数已删除

// ============================================
// 辅助函数
// ============================================

function parseWallet(row: Record<string, unknown>): UnifiedWallet {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    owner_id: String(row.owner_id || row.user_id),  // Fallback to user_id for backward compatibility
    balance_usd: parseFloat(String(row.balance_usd)),
    total_recharged_usd: parseFloat(String(row.total_recharged_usd)),
    total_consumed_usd: parseFloat(String(row.total_consumed_usd)),
    is_active: Boolean(row.is_active),
    migrated_from_developer_cny: row.migrated_from_developer_cny ? parseFloat(String(row.migrated_from_developer_cny)) : null,
    migrated_from_player_credits: row.migrated_from_player_credits ? parseFloat(String(row.migrated_from_player_credits)) : null,
    migration_timestamp: row.migration_timestamp ? String(row.migration_timestamp) : null,
    last_daily_refresh: row.last_daily_refresh ? String(row.last_daily_refresh) : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    max_overdraft_usd: row.max_overdraft_usd ? parseFloat(String(row.max_overdraft_usd)) : 10.0,  // Default $10 overdraft
    is_ai_blocked: Boolean(row.is_ai_blocked)
  }
}

function parseTransaction(row: Record<string, unknown>): UnifiedTransaction {
  return {
    id: String(row.id),
    wallet_id: String(row.wallet_id),
    user_id: String(row.user_id),
    transaction_type: String(row.transaction_type) as TransactionType,
    amount_usd: parseFloat(String(row.amount_usd)),
    balance_before_usd: parseFloat(String(row.balance_before_usd)),
    balance_after_usd: parseFloat(String(row.balance_after_usd)),
    game_id: row.game_id ? String(row.game_id) : null,
    model_usage_id: row.model_usage_id ? String(row.model_usage_id) : null,
    payment_method: row.payment_method ? String(row.payment_method) : null,
    payment_id: row.payment_id ? String(row.payment_id) : null,
    payment_intent: row.payment_intent ? String(row.payment_intent) : null,
    stripe_currency: row.stripe_currency ? String(row.stripe_currency) : null,
    stripe_amount: row.stripe_amount ? parseFloat(String(row.stripe_amount)) : null,
    model_name: row.model_name ? String(row.model_name) : null,
    provider: row.provider ? String(row.provider) : null,
    prompt_tokens: row.prompt_tokens ? Number(row.prompt_tokens) : null,
    completion_tokens: row.completion_tokens ? Number(row.completion_tokens) : null,
    total_tokens: row.total_tokens ? Number(row.total_tokens) : null,
    description: row.description ? String(row.description) : null,
    metadata: row.metadata as Record<string, unknown> | null,
    created_at: String(row.created_at)
  }
}

// ============================================
// 货币格式化（简单版本，详细版在currency-display.ts）
// ============================================

/**
 * 将USD金额转换为人民币显示值
 */
export function usdToCnyDisplay(usdAmount: number): number {
  return usdAmount * USD_TO_CNY_DISPLAY_RATE
}

/**
 * 格式化USD金额
 */
export function formatUsd(amount: number): string {
  return `$${amount.toFixed(2)}`
}

/**
 * 格式化USD金额（带人民币预估）
 */
export function formatUsdWithCny(amount: number): string {
  const cny = usdToCnyDisplay(amount)
  return `$${amount.toFixed(2)} (约¥${cny.toFixed(2)})`
}

// ============================================
// API响应格式化（使用字符串避免精度丢失）
// ============================================

export interface WalletApiResponse {
  id: string
  user_id: string
  balance_usd: string  // 字符串格式避免精度丢失
  total_recharged_usd: string
  total_consumed_usd: string
  is_active: boolean
  // 便捷显示字段
  balance_display: string  // 如 "$12.34"
  balance_cny_estimate: string  // 如 "约¥86.38"
  created_at: string
  updated_at: string
}

export interface TransactionApiResponse {
  id: string
  wallet_id: string
  user_id: string
  transaction_type: TransactionType
  amount_usd: string  // 字符串格式
  balance_before_usd: string
  balance_after_usd: string
  amount_display: string  // 如 "+$5.00" 或 "-$0.01"
  game_id: string | null
  model_usage_id: string | null
  payment_method: string | null
  model_name: string | null
  provider: string | null
  prompt_tokens: number | null
  completion_tokens: number | null
  total_tokens: number | null
  description: string | null
  created_at: string
}

/**
 * 将钱包对象转换为API响应格式（使用字符串金额）
 */
export function walletToApiResponse(wallet: UnifiedWallet, showCnyEstimate: boolean = false): WalletApiResponse {
  const balance = wallet.balance_usd
  return {
    id: wallet.id,
    user_id: wallet.user_id,
    balance_usd: balance.toFixed(8),  // 保留8位小数的字符串
    total_recharged_usd: wallet.total_recharged_usd.toFixed(8),
    total_consumed_usd: wallet.total_consumed_usd.toFixed(8),
    is_active: wallet.is_active,
    balance_display: formatBalanceForDisplay(balance),
    balance_cny_estimate: showCnyEstimate ? `约¥${usdToCnyDisplay(balance).toFixed(2)}` : '',
    created_at: wallet.created_at,
    updated_at: wallet.updated_at
  }
}

/**
 * 将交易记录转换为API响应格式
 */
export function transactionToApiResponse(tx: UnifiedTransaction): TransactionApiResponse {
  const amount = tx.amount_usd
  const sign = amount >= 0 ? '+' : ''
  return {
    id: tx.id,
    wallet_id: tx.wallet_id,
    user_id: tx.user_id,
    transaction_type: tx.transaction_type,
    amount_usd: amount.toFixed(8),
    balance_before_usd: tx.balance_before_usd.toFixed(8),
    balance_after_usd: tx.balance_after_usd.toFixed(8),
    amount_display: `${sign}${formatBalanceForDisplay(amount)}`,
    game_id: tx.game_id,
    model_usage_id: tx.model_usage_id,
    payment_method: tx.payment_method,
    model_name: tx.model_name,
    provider: tx.provider,
    prompt_tokens: tx.prompt_tokens,
    completion_tokens: tx.completion_tokens,
    total_tokens: tx.total_tokens,
    description: tx.description,
    created_at: tx.created_at
  }
}

/**
 * 智能格式化余额显示
 * - 大于等于1美元: 显示2位小数 ($12.34)
 * - 0.01-1美元: 显示4位小数 ($0.1234)
 * - 小于0.01美元: 显示6位小数 ($0.001234)
 */
export function formatBalanceForDisplay(amount: number): string {
  const absAmount = Math.abs(amount)
  const sign = amount < 0 ? '-' : ''

  if (absAmount >= 1) {
    return `${sign}$${absAmount.toFixed(2)}`
  } else if (absAmount >= 0.01) {
    return `${sign}$${absAmount.toFixed(4)}`
  } else if (absAmount >= 0.0001) {
    return `${sign}$${absAmount.toFixed(6)}`
  } else if (absAmount === 0) {
    return '$0.00'
  } else {
    return `${sign}$${absAmount.toFixed(8)}`
  }
}
