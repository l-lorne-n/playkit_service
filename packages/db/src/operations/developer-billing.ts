/**
 * 开发者计费系统相关功能
 *
 * 已迁移到 unified_wallet 系统
 * 此文件保留向后兼容的函数签名，内部调用 unified-wallet 模块
 *
 * 保留的独立表功能：
 * - developer_records (消费记录) - 仍使用独立表
 * - developer_gift_types/claims (礼品系统)
 * - recharge_promotions/claims (充值活动)
 */

import { eq, and, or, desc, sql, isNull, count } from "drizzle-orm"
import { db } from "../drizzle"
import {
  developer_gift_types,
  developer_gift_claims,
  recharge_promotions,
  recharge_promotion_claims,
  developer_recharge_records,
} from "../schema/schema"
import {
  ensureWallet,
  getWallet,
  rechargeWallet,
  chargeWallet,
  getTransactions,
  setWalletActive,
  UnifiedWallet,
  UnifiedTransaction,
} from "./unified-wallet"
import { DeveloperAccount, DeveloperRecord, DeveloperGiftType, DeveloperGiftClaim, RechargePromotion, RechargePromotionClaim } from "../types"

// ============================================
// 兼容旧接口的类型转换
// ============================================

/**
 * 将 UnifiedWallet 转换为兼容的 DeveloperAccount 格式
 */
function walletToDeveloperAccount(wallet: UnifiedWallet): DeveloperAccount {
  return {
    id: wallet.id,
    user_id: wallet.user_id,
    balance: wallet.balance_usd,
    total_recharged: wallet.total_recharged_usd,
    total_consumed: wallet.total_consumed_usd,
    is_active: wallet.is_active,
    created_at: wallet.created_at,
    updated_at: wallet.updated_at,
  }
}

// ============================================
// 核心计费功能（迁移到 unified_wallet）
// ============================================

/**
 * 创建或获取开发者账户
 * 已迁移：操作 unified_wallet 表
 */
export async function ensureDeveloperAccount(userId: string): Promise<DeveloperAccount> {
  const wallet = await ensureWallet(userId)
  return walletToDeveloperAccount(wallet)
}

/**
 * 获取开发者账户信息
 * 已迁移：查询 unified_wallet 表
 */
export async function getDeveloperAccount(userId: string): Promise<DeveloperAccount | null> {
  const wallet = await getWallet(userId)
  if (!wallet) return null
  return walletToDeveloperAccount(wallet)
}

/**
 * 充值开发者账户
 * 已迁移：操作 unified_wallet 表
 */
export async function rechargeDeveloperAccount(
  userId: string,
  amount: number,
  description: string = '账户充值',
  paymentMethod: string = 'admin',
  paymentId: string | null = null,
  paymentIntent: string | null = null
): Promise<DeveloperAccount> {
  const numericAmount = Number(amount)

  const wallet = await rechargeWallet(userId, numericAmount, {
    paymentMethod,
    paymentId: paymentId || undefined,
    paymentIntent: paymentIntent || undefined,
    description,
  })

  return walletToDeveloperAccount(wallet)
}

/**
 * 扣除开发者账户余额（用于平台托管模型）
 * 已迁移：操作 unified_wallet 表
 */
export async function chargeDeveloperAccount(
  userId: string,
  gameId: string,
  modelUsageId: string,
  amount: number,
  modelName: string,
  provider: string,
  promptTokens: number,
  completionTokens: number,
  totalTokens: number
): Promise<{ success: boolean; newBalance: number; error?: string }> {
  const numericAmount = Number(amount)

  console.log(`[BILLING] Charging user ${userId} for model ${modelName} - amount: ${numericAmount}`)

  const result = await chargeWallet(userId, numericAmount, {
    gameId,
    modelUsageId,
    modelName,
    provider,
    promptTokens,
    completionTokens,
    totalTokens,
    description: `API call: ${modelName}`,
  })

  return result
}

/**
 * 获取开发者消费记录
 * 查询 unified_transactions 表（type='consumption'）
 */
export async function getDeveloperRecords(
  userId: string,
  limit: number = 50,
  offset: number = 0
): Promise<DeveloperRecord[]> {
  try {
    const transactions = await getTransactions(userId, {
      type: 'consumption',
      limit,
      offset,
    })

    // 转换为兼容的 DeveloperRecord 格式
    return transactions.map(transactionToDeveloperRecord)
  } catch (error) {
    console.error('Error getting developer records:', error)
    throw new Error('Failed to get developer records')
  }
}

/**
 * 获取开发者充值记录
 * 查询 unified_transactions 表（type='recharge'）
 */
export async function getDeveloperRechargeRecords(
  userId: string,
  limit: number = 50,
  offset: number = 0
): Promise<any[]> {
  try {
    const transactions = await getTransactions(userId, {
      type: 'recharge',
      limit,
      offset,
    })

    // 转换为兼容格式
    return transactions.map(tx => ({
      id: tx.id,
      developer_account_id: tx.wallet_id,
      user_id: tx.user_id,
      amount: tx.amount_usd,
      balance_before: tx.balance_before_usd,
      balance_after: tx.balance_after_usd,
      payment_method: tx.payment_method,
      payment_id: tx.payment_id,
      payment_intent: tx.payment_intent,
      description: tx.description,
      status: 'completed',
      created_at: tx.created_at,
    }))
  } catch (error) {
    console.error('Error getting developer recharge records:', error)
    throw new Error('Failed to get developer recharge records')
  }
}

/**
 * 获取游戏的开发者消费记录
 * 查询 unified_transactions 表
 */
export async function getDeveloperRecordsByGame(
  userId: string,
  gameId: string,
  limit: number = 50,
  offset: number = 0
): Promise<DeveloperRecord[]> {
  try {
    const transactions = await getTransactions(userId, {
      type: 'consumption',
      gameId,
      limit,
      offset,
    })

    return transactions.map(transactionToDeveloperRecord)
  } catch (error) {
    console.error('Error getting developer records by game:', error)
    throw new Error('Failed to get developer records by game')
  }
}

/**
 * 创建开发者账户（不自动领取礼品）
 * 已迁移：创建 unified_wallet 记录
 */
export async function createDeveloperAccount(userId: string): Promise<DeveloperAccount> {
  const wallet = await ensureWallet(userId)
  return walletToDeveloperAccount(wallet)
}

/**
 * 将 UnifiedTransaction 转换为兼容的 DeveloperRecord 格式
 */
function transactionToDeveloperRecord(tx: UnifiedTransaction): DeveloperRecord {
  return {
    id: tx.id,
    developer_account_id: tx.wallet_id,
    user_id: tx.user_id,
    game_id: tx.game_id || '',
    model_usage_id: tx.model_usage_id || '',
    amount: Math.abs(tx.amount_usd), // DeveloperRecord expects positive amount
    balance_before: tx.balance_before_usd,
    balance_after: tx.balance_after_usd,
    model_name: tx.model_name || '',
    provider: tx.provider || '',
    prompt_tokens: tx.prompt_tokens || 0,
    completion_tokens: tx.completion_tokens || 0,
    total_tokens: tx.total_tokens || 0,
    created_at: tx.created_at,
  }
}

// ============================================
// 礼品系统（使用独立表）
// ============================================

/**
 * 获取礼品类型信息
 */
export async function getGiftType(name: string): Promise<DeveloperGiftType | null> {
  try {
    const result = await db
      .select()
      .from(developer_gift_types)
      .where(and(
        eq(developer_gift_types.name, name),
        eq(developer_gift_types.is_active, true)
      ))
      .limit(1)

    if (result.length === 0) return null

    const gift = result[0]
    return {
      ...gift,
      amount: Number(gift.amount),
    } as DeveloperGiftType
  } catch (error) {
    console.error('Error getting gift type:', error)
    return null
  }
}

/**
 * 获取用户可领取的礼品
 */
export async function getAvailableGiftsForUser(userId: string, userRole: string): Promise<DeveloperGiftType[]> {
  try {
    // 礼包仅发放给个人工作区（owner 为 user_xxx）；组织工作区（org_xxx）不参与发放
    if (userId.startsWith('org_')) {
      return []
    }

    const result = await db
      .select({
        gt: developer_gift_types,
      })
      .from(developer_gift_types)
      .leftJoin(
        developer_gift_claims,
        and(
          eq(developer_gift_claims.gift_type_id, developer_gift_types.id),
          eq(developer_gift_claims.user_id, userId)
        )
      )
      .where(and(
        eq(developer_gift_types.is_active, true),
        isNull(developer_gift_claims.id), // 用户还未领取
        eq(developer_gift_types.auto_claim, false) // 非自动领取
      ))

    // 过滤符合条件的礼品
    const now = new Date()
    const validGifts: DeveloperGiftType[] = []

    for (const row of result) {
      const giftRaw = row.gt
      const gift: DeveloperGiftType = {
        ...giftRaw,
        amount: Number(giftRaw.amount),
      } as DeveloperGiftType
      const conditions = gift.claim_condition || {}
      let isValid = true

      // player/developer share the baseline product identity after identity merge.
      const developerRoles = ['player', 'developer', 'maintainer', 'administrator', 'super_admin', 'creator']
      if (!developerRoles.includes(userRole)) {
        isValid = false
      }

      // 检查指定用户ID
      if (isValid && conditions.targeted_user_id && conditions.targeted_user_id !== userId) {
        isValid = false
      }

      // 检查时间范围
      if (isValid && conditions.valid_from) {
        const validFrom = new Date(conditions.valid_from)
        if (now < validFrom) isValid = false
      }

      if (isValid && conditions.valid_until) {
        const validUntil = new Date(conditions.valid_until)
        if (now > validUntil) isValid = false
      }

      // 检查账户年龄（使用 unified_wallet）
      if (isValid && conditions.min_account_age) {
        try {
          const wallet = await getWallet(userId)
          if (wallet) {
            const accountAge = Math.floor((now.getTime() - new Date(wallet.created_at).getTime()) / (1000 * 60 * 60 * 24))
            if (accountAge < conditions.min_account_age) isValid = false
          }
        } catch (error) {
          console.error('Error checking account age:', error)
        }
      }

      // 检查总领取数量限制
      if (isValid && conditions.maximum_claims) {
        try {
          const totalClaims = await db
            .select({ count: count() })
            .from(developer_gift_claims)
            .where(eq(developer_gift_claims.gift_type_id, gift.id))

          if (totalClaims[0].count >= conditions.maximum_claims) {
            isValid = false
          }
        } catch (error) {
          console.error('Error checking maximum claims:', error)
        }
      }

      if (isValid) {
        validGifts.push(gift)
      }
    }

    return validGifts
  } catch (error) {
    console.error('Error getting available gifts for user:', error)
    return []
  }
}

/**
 * 为用户领取礼品
 * 已迁移：使用 unified_wallet 添加余额
 *
 * 注意：rechargeWallet 内部有自己的事务，所以这里分步处理：
 * 1. 先检查并记录领取（claimed 状态）
 * 2. 调用 rechargeWallet 添加余额
 * 3. 更新状态为 processed
 */
export async function claimGiftForUser(userId: string, giftName: string, isAuto: boolean = false): Promise<{ success: boolean; message?: string; amount?: number; giftName?: string }> {
  try {
    // 礼包仅发放给个人工作区（owner 为 user_xxx）；组织工作区（org_xxx）不是发放对象，
    // 对其而言礼包不存在（兜底防直连/伪造请求，正常 UI 不会向 org 展示礼包）
    if (userId.startsWith('org_')) {
      return { success: false, message: '礼品不存在或已停用' }
    }

    // 获取礼品信息
    const giftType = await getGiftType(giftName)
    if (!giftType) {
      return { success: false, message: '礼品不存在或已停用' }
    }

    // 检查是否已领取
    const existingClaim = await db
      .select()
      .from(developer_gift_claims)
      .where(and(
        eq(developer_gift_claims.user_id, userId),
        eq(developer_gift_claims.gift_type_id, giftType.id)
      ))
      .limit(1)

    if (existingClaim.length > 0) {
      return { success: false, message: '礼品已领取过' }
    }

    // 记录领取（claimed 状态，作为幂等性保护）
    await db
      .insert(developer_gift_claims)
      .values({
        user_id: userId,
        gift_type_id: giftType.id,
        amount_claimed: giftType.amount.toString(),
        status: 'claimed',
      })
      .onConflictDoNothing()

    // 处理不同类型的礼品
    const giftAmount = Number(giftType.amount)
    if (giftType.gift_type === 'balance' && giftAmount > 0) {
      // 使用 unified_wallet 添加余额（内部有自己的事务）
      await rechargeWallet(userId, giftAmount, {
        paymentMethod: 'gift',
        paymentId: giftType.id,
        description: `礼品领取: ${giftType.display_name}`,
        metadata: {
          gift_type_id: giftType.id,
          gift_name: giftType.name,
          is_auto_claim: isAuto,
        },
      })

      // 更新领取状态为已处理
      await db
        .update(developer_gift_claims)
        .set({
          status: 'processed',
          processed_at: sql`CURRENT_TIMESTAMP`,
        })
        .where(and(
          eq(developer_gift_claims.user_id, userId),
          eq(developer_gift_claims.gift_type_id, giftType.id)
        ))
    }

    return {
      success: true,
      giftName: giftType.display_name,
      amount: giftType.amount
    }
  } catch (error) {
    console.error('Error claiming gift for user:', error)
    return { success: false, message: '领取失败，请稍后重试' }
  }
}

/**
 * 获取用户的礼品领取记录
 */
export async function getUserGiftClaims(userId: string): Promise<(DeveloperGiftClaim & { gift_type: DeveloperGiftType })[]> {
  try {
    const result = await db
      .select({
        claim: developer_gift_claims,
        gift_type: developer_gift_types,
      })
      .from(developer_gift_claims)
      .innerJoin(
        developer_gift_types,
        eq(developer_gift_claims.gift_type_id, developer_gift_types.id)
      )
      .where(eq(developer_gift_claims.user_id, userId))
      .orderBy(desc(developer_gift_claims.claimed_at))

    return result.map(row => ({
      ...row.claim,
      amount_claimed: Number(row.claim.amount_claimed),
      gift_type: {
        ...row.gift_type,
        amount: Number(row.gift_type.amount),
      } as DeveloperGiftType
    })) as (DeveloperGiftClaim & { gift_type: DeveloperGiftType })[]
  } catch (error) {
    console.error('Error getting user gift claims:', error)
    return []
  }
}

// ============================================
// 充值活动相关函数（使用独立表）
// ============================================

/**
 * 获取所有活跃的充值活动
 */
export async function getActivePromotions(): Promise<RechargePromotion[]> {
  try {
    const now = new Date().toISOString()
    const result = await db
      .select()
      .from(recharge_promotions)
      .where(and(
        eq(recharge_promotions.is_active, true),
        or(
          isNull(recharge_promotions.valid_from),
          sql`${recharge_promotions.valid_from} <= ${now}`
        ),
        or(
          isNull(recharge_promotions.valid_until),
          sql`${recharge_promotions.valid_until} >= ${now}`
        )
      ))
      .orderBy(desc(recharge_promotions.created_at))

    return result.map(promo => ({
      ...promo,
      discount_rate: promo.discount_rate ? Number(promo.discount_rate) : null,
      discount_amount: promo.discount_amount ? Number(promo.discount_amount) : null,
      max_discount: promo.max_discount ? Number(promo.max_discount) : null,
      min_amount: promo.min_amount ? Number(promo.min_amount) : null,
    })) as RechargePromotion[]
  } catch (error) {
    console.error('Error getting active promotions:', error)
    return []
  }
}

/**
 * 根据名称获取充值活动
 */
export async function getPromotionByName(name: string): Promise<RechargePromotion | null> {
  try {
    const result = await db
      .select()
      .from(recharge_promotions)
      .where(and(
        eq(recharge_promotions.name, name),
        eq(recharge_promotions.is_active, true)
      ))
      .limit(1)

    if (result.length === 0) return null

    const promo = result[0]
    return {
      ...promo,
      discount_rate: promo.discount_rate ? Number(promo.discount_rate) : null,
      discount_amount: promo.discount_amount ? Number(promo.discount_amount) : null,
      max_discount: promo.max_discount ? Number(promo.max_discount) : null,
      min_amount: promo.min_amount ? Number(promo.min_amount) : null,
    } as RechargePromotion
  } catch (error) {
    console.error('Error getting promotion by name:', error)
    return null
  }
}

/**
 * 检查用户是否已使用过某个充值活动
 */
export async function hasUserClaimedPromotion(userId: string, promotionId: string): Promise<boolean> {
  try {
    const result = await db
      .select({ count: count() })
      .from(recharge_promotion_claims)
      .where(and(
        eq(recharge_promotion_claims.user_id, userId),
        eq(recharge_promotion_claims.promotion_id, promotionId)
      ))

    // 确保 count 转换为数字进行比较
    return Number(result[0].count) > 0
  } catch (error) {
    console.error('Error checking if user claimed promotion:', error)
    return false
  }
}

/**
 * 获取用户可用的充值活动
 * @param userId 用户ID
 * @param amount 充值金额
 * @returns 可用的充值活动，按优惠力度排序（优惠最大的在前）
 */
export async function getAvailablePromotionsForUser(userId: string, amount: number): Promise<RechargePromotion[]> {
  try {
    const activePromotions = await getActivePromotions()
    const availablePromotions: RechargePromotion[] = []

    for (const promotion of activePromotions) {
      // 检查最小充值金额要求
      if (promotion.min_amount && amount < promotion.min_amount) {
        continue
      }

      // 根据活动类型检查用户是否可用
      if (promotion.promotion_type === 'first_recharge') {
        // 首充活动：仅检查用户是否已使用过此优惠ID（移除了"从未充值"的检查）
        const hasClaimed = await hasUserClaimedPromotion(userId, promotion.id)
        if (hasClaimed) {
          continue
        }
      } else if (promotion.promotion_type === 'cumulative') {
        // 累充活动：未实现，跳过
        continue
      } else {
        // 其他类型活动（如限时优惠）：检查用户是否已使用过
        const hasClaimed = await hasUserClaimedPromotion(userId, promotion.id)
        if (hasClaimed) {
          continue
        }
      }

      availablePromotions.push(promotion)
    }

    // 按优惠力度排序（优惠最大的在前）
    availablePromotions.sort((a, b) => {
      const discountA = calculatePromotionDiscount(amount, a)
      const discountB = calculatePromotionDiscount(amount, b)
      return discountB - discountA
    })

    return availablePromotions
  } catch (error) {
    console.error('Error getting available promotions for user:', error)
    return []
  }
}

/**
 * 计算充值活动的优惠金额
 * @param amount 充值金额
 * @param promotion 充值活动
 * @returns 优惠金额
 */
export function calculatePromotionDiscount(amount: number, promotion: RechargePromotion): number {
  let discount = 0

  // 如果有固定优惠金额，直接使用
  if (promotion.discount_amount) {
    discount = promotion.discount_amount
  }
  // 如果有折扣率，计算优惠金额
  else if (promotion.discount_rate) {
    // 优惠金额 = 原价 × (1 - 折扣率)
    // 例如：100元 × (1 - 0.75) = 25元优惠
    discount = amount * (1 - promotion.discount_rate)
  }

  // 应用最大优惠限制
  if (promotion.max_discount && discount > promotion.max_discount) {
    discount = promotion.max_discount
  }

  // 确保优惠金额不超过原价
  if (discount > amount) {
    discount = amount
  }

  // 保留两位小数
  return Math.round(discount * 100) / 100
}

/**
 * 记录充值活动使用
 */
export async function recordPromotionClaim(
  promotionId: string,
  userId: string,
  rechargeRecordId: string | null,
  originalAmount: number,
  discountAmount: number,
  finalAmount: number
): Promise<void> {
  try {
    await db
      .insert(recharge_promotion_claims)
      .values({
        promotion_id: promotionId,
        user_id: userId,
        recharge_record_id: rechargeRecordId,
        original_amount: originalAmount.toString(),
        discount_amount: discountAmount.toString(),
        final_amount: finalAmount.toString(),
      })
  } catch (error) {
    console.error('Error recording promotion claim:', error)
    throw new Error('Failed to record promotion claim')
  }
}

/**
 * 获取用户的充值活动使用记录
 */
export async function getUserPromotionClaims(userId: string): Promise<(RechargePromotionClaim & { promotion: RechargePromotion })[]> {
  try {
    const result = await db
      .select({
        claim: recharge_promotion_claims,
        promotion: recharge_promotions,
      })
      .from(recharge_promotion_claims)
      .innerJoin(
        recharge_promotions,
        eq(recharge_promotion_claims.promotion_id, recharge_promotions.id)
      )
      .where(eq(recharge_promotion_claims.user_id, userId))
      .orderBy(desc(recharge_promotion_claims.claimed_at))

    return result.map(row => ({
      ...row.claim,
      original_amount: Number(row.claim.original_amount),
      discount_amount: Number(row.claim.discount_amount),
      final_amount: Number(row.claim.final_amount),
      promotion: {
        ...row.promotion,
        discount_rate: row.promotion.discount_rate ? Number(row.promotion.discount_rate) : null,
        discount_amount: row.promotion.discount_amount ? Number(row.promotion.discount_amount) : null,
        max_discount: row.promotion.max_discount ? Number(row.promotion.max_discount) : null,
        min_amount: row.promotion.min_amount ? Number(row.promotion.min_amount) : null,
      } as RechargePromotion
    })) as (RechargePromotionClaim & { promotion: RechargePromotion })[]
  } catch (error) {
    console.error('Error getting user promotion claims:', error)
    return []
  }
}

// ============================================
// 导出 unified-wallet 相关功能（便于其他模块使用）
// ============================================

export { setWalletActive }
