// 玩家充值计费系统相关功能
import { eq, and, or, desc, sql as drizzleSql, isNull, gt, lte, count } from "drizzle-orm"
import { db } from "../drizzle"
import {
  player_recharge_records,
  recharge_promotions,
  recharge_promotion_claims
} from "../schema/schema"
import { RechargePromotion, RechargePromotionClaim } from "../types"
import { addUserCredits } from "./credits"
import { createCreditTransaction } from "./transactions"
import { calculateCreditsFromAmount, type Currency } from "../lib/currency-config"

// 【已弃用】玩家充值汇率（仅CNY使用）：10元人民币 = 100 Credits
// Deprecated: Use calculateCreditsFromAmount from currency-config.ts
export const PLAYER_RECHARGE_RATE = 10

/**
 * 玩家充值记录接口（扩展支持多货币）
 */
export interface PlayerRechargeRecord {
  id: string
  user_id: string
  amount: number // 充值金额(原始货币)
  credits_granted: number // 获得的Credits数量
  currency?: string // 货币类型（cny/usd）
  original_amount?: number // 原始金额（应用优惠前）
  discount_amount: number // 优惠金额
  promotion_id?: string // 使用的优惠活动
  payment_method: string
  payment_id?: string
  payment_intent?: string
  player_token?: string
  status: string
  description?: string
  created_at: Date
}

/**
 * Transform database row to PlayerRechargeRecord
 */
function transformPlayerRechargeRecord(row: any): PlayerRechargeRecord {
  return {
    id: row.id,
    user_id: row.user_id,
    amount: Number(row.amount),
    credits_granted: Number(row.credits_granted),
    original_amount: row.original_amount ? Number(row.original_amount) : undefined,
    discount_amount: Number(row.discount_amount),
    promotion_id: row.promotion_id || undefined,
    payment_method: row.payment_method,
    payment_id: row.payment_id || undefined,
    payment_intent: row.payment_intent || undefined,
    player_token: row.player_token || undefined,
    status: row.status,
    description: row.description || undefined,
    created_at: new Date(row.created_at)
  }
}

/**
 * Transform database row to RechargePromotion
 */
function transformRechargePromotion(row: any): RechargePromotion {
  return {
    id: row.id,
    name: row.name,
    display_name: row.display_name,
    description: row.description || null,
    promotion_type: row.promotion_type,
    discount_rate: row.discount_rate ? Number(row.discount_rate) : null,
    discount_amount: row.discount_amount ? Number(row.discount_amount) : null,
    max_discount: row.max_discount ? Number(row.max_discount) : null,
    min_amount: row.min_amount ? Number(row.min_amount) : null,
    is_active: row.is_active,
    valid_from: row.valid_from || null,
    valid_until: row.valid_until || null,
    metadata: row.metadata || null,
    created_at: row.created_at,
    updated_at: row.updated_at
  }
}

/**
 * 获取激活的玩家充值活动
 */
export async function getActivePlayerPromotions(): Promise<RechargePromotion[]> {
  try {
    const result = await db
      .select()
      .from(recharge_promotions)
      .where(
        and(
          eq(recharge_promotions.is_active, true),
          or(
            eq(recharge_promotions.target_type, 'player'),
            eq(recharge_promotions.target_type, 'both')
          ),
          or(
            isNull(recharge_promotions.valid_from),
            lte(recharge_promotions.valid_from, drizzleSql`CURRENT_TIMESTAMP`)
          ),
          or(
            isNull(recharge_promotions.valid_until),
            gt(recharge_promotions.valid_until, drizzleSql`CURRENT_TIMESTAMP`)
          )
        )
      )
      .orderBy(desc(recharge_promotions.created_at))

    return result.map(transformRechargePromotion)
  } catch (error) {
    console.error('Error getting active player promotions:', error)
    return []
  }
}

/**
 * 检查用户是否已使用过某个充值活动
 */
export async function hasPlayerClaimedPromotion(userId: string, promotionId: string): Promise<boolean> {
  try {
    const result = await db
      .select({ count: count() })
      .from(recharge_promotion_claims)
      .where(
        and(
          eq(recharge_promotion_claims.user_id, userId),
          eq(recharge_promotion_claims.promotion_id, promotionId)
        )
      )

    return Number(result[0]?.count || 0) > 0
  } catch (error) {
    console.error('Error checking if player claimed promotion:', error)
    return false
  }
}

/**
 * 获取玩家可用的充值活动
 * @param userId 用户ID
 * @param amount 充值金额(人民币)
 * @returns 可用的充值活动，按优惠力度排序（优惠最大的在前）
 */
export async function getAvailablePlayerPromotions(userId: string, amount: number): Promise<RechargePromotion[]> {
  try {
    const activePromotions = await getActivePlayerPromotions()
    const availablePromotions: RechargePromotion[] = []

    for (const promotion of activePromotions) {
      // 检查最小充值金额要求
      if (promotion.min_amount && amount < promotion.min_amount) {
        continue
      }

      // 根据活动类型检查用户是否可用
      if (promotion.promotion_type === 'first_recharge') {
        // 首充活动：检查用户是否已使用过此优惠ID
        const hasClaimed = await hasPlayerClaimedPromotion(userId, promotion.id)
        if (hasClaimed) {
          continue
        }
      } else if (promotion.promotion_type === 'cumulative') {
        // 累充活动：未实现，跳过
        continue
      } else {
        // 其他类型活动（如限时优惠）：检查用户是否已使用过
        const hasClaimed = await hasPlayerClaimedPromotion(userId, promotion.id)
        if (hasClaimed) {
          continue
        }
      }

      availablePromotions.push(promotion)
    }

    // 按优惠力度排序（优惠最大的在前）
    availablePromotions.sort((a, b) => {
      const discountA = calculatePlayerPromotionDiscount(amount, a)
      const discountB = calculatePlayerPromotionDiscount(amount, b)
      return discountB - discountA
    })

    return availablePromotions
  } catch (error) {
    console.error('Error getting available player promotions:', error)
    return []
  }
}

/**
 * 计算玩家充值活动的优惠金额
 * @param amount 充值金额(人民币)
 * @param promotion 充值活动
 * @returns 优惠金额(人民币)
 */
export function calculatePlayerPromotionDiscount(amount: number, promotion: RechargePromotion): number {
  let discount = 0

  // 如果有固定优惠金额，直接使用
  if (promotion.discount_amount) {
    discount = promotion.discount_amount
  }
  // 如果有折扣率，计算优惠金额
  else if (promotion.discount_rate) {
    // 优惠金额 = 原价 × (1 - 折扣率)
    // 例如：100元 × (1 - 0.8) = 20元优惠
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
 * 【已弃用】计算充值后获得的Credits数量（仅CNY）
 * Deprecated: Use calculateCreditsFromAmount from currency-config.ts
 */
export function calculateCreditsFromRMB(amountRMB: number): number {
  return Math.round(amountRMB * PLAYER_RECHARGE_RATE * 100) / 100
}

/**
 * 创建玩家充值记录并充值Credits（支持多货币）
 * @param userId 用户ID
 * @param amount 充值金额
 * @param currency 货币类型（cny/usd）
 * @param creditsGranted 获得的Credits数量（由调用方计算）
 * @param paymentMethod 支付方式
 * @param paymentId Stripe Checkout Session ID
 * @param paymentIntent Stripe Payment Intent ID
 * @param playerToken 充值时使用的playerToken
 * @param promotionId 使用的优惠活动ID（可选）
 * @param originalAmount 原始金额（应用优惠前）
 * @param discountAmount 优惠金额
 * @returns 充值记录
 */
export async function createPlayerRechargeRecord(
  userId: string,
  amount: number,
  currency: Currency = 'cny',
  creditsGranted: number,
  paymentMethod: string = 'stripe',
  paymentId: string | null = null,
  paymentIntent: string | null = null,
  playerToken: string | null = null,
  promotionId: string | null = null,
  originalAmount: number | null = null,
  discountAmount: number = 0
): Promise<PlayerRechargeRecord> {
  try {
    const currencySymbol = currency === 'cny' ? '¥' : '$'
    const description = `充值${currencySymbol}${amount}，获得${creditsGranted} Credits`

    // 使用 Drizzle 的事务
    const record = await db.transaction(async (tx) => {
      // 1. 创建充值记录
      const rechargeRecordResult = await tx
        .insert(player_recharge_records)
        .values({
          user_id: userId,
          amount: amount.toString(),
          credits_granted: creditsGranted.toString(),
          original_amount: originalAmount?.toString() || null,
          discount_amount: discountAmount.toString(),
          promotion_id: promotionId || null,
          payment_method: paymentMethod,
          payment_id: paymentId || null,
          payment_intent: paymentIntent || null,
          player_token: playerToken || null,
          status: 'completed',
          description: description
        })
        .returning()

      const record = transformPlayerRechargeRecord(rechargeRecordResult[0])

      // 2. 增加用户Credits
      await addUserCredits(userId, creditsGranted)

      // 3. 创建Credit交易记录
      await createCreditTransaction({
        userId,
        amount: creditsGranted,
        transactionType: 'recharge',
        description: `玩家充值${currencySymbol}${amount}`,
        relatedData: {
          recharge_record_id: record.id,
          amount: amount,
          currency: currency,
          promotion_id: promotionId
        }
      })

      // 4. 如果使用了优惠活动，记录使用
      if (promotionId && originalAmount) {
        await recordPlayerPromotionClaim(
          promotionId,
          userId,
          record.id,
          originalAmount,
          discountAmount,
          amount
        )
      }

      return record
    })

    return record
  } catch (error) {
    console.error('Error creating player recharge record:', error)
    throw new Error('Failed to create player recharge record')
  }
}

/**
 * 记录玩家充值活动使用
 */
export async function recordPlayerPromotionClaim(
  promotionId: string,
  userId: string,
  rechargeRecordId: string,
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
        final_amount: finalAmount.toString()
      })
  } catch (error) {
    console.error('Error recording player promotion claim:', error)
    throw new Error('Failed to record player promotion claim')
  }
}

/**
 * 获取玩家充值记录
 * @param userId 用户ID
 * @param limit 限制数量
 * @param offset 偏移量
 * @returns 充值记录列表
 */
export async function getPlayerRechargeRecords(
  userId: string,
  limit: number = 20,
  offset: number = 0
): Promise<PlayerRechargeRecord[]> {
  try {
    const result = await db
      .select()
      .from(player_recharge_records)
      .where(eq(player_recharge_records.user_id, userId))
      .orderBy(desc(player_recharge_records.created_at))
      .limit(limit)
      .offset(offset)

    return result.map(transformPlayerRechargeRecord)
  } catch (error) {
    console.error('Error getting player recharge records:', error)
    return []
  }
}

/**
 * 获取玩家充值记录（包含优惠活动信息）
 */
export async function getPlayerRechargeRecordsWithPromotion(
  userId: string,
  limit: number = 20,
  offset: number = 0
): Promise<(PlayerRechargeRecord & { promotion?: RechargePromotion })[]> {
  try {
    const result = await db
      .select({
        // All player_recharge_records fields
        id: player_recharge_records.id,
        user_id: player_recharge_records.user_id,
        amount: player_recharge_records.amount,
        credits_granted: player_recharge_records.credits_granted,
        original_amount: player_recharge_records.original_amount,
        discount_amount: player_recharge_records.discount_amount,
        promotion_id: player_recharge_records.promotion_id,
        payment_method: player_recharge_records.payment_method,
        payment_id: player_recharge_records.payment_id,
        payment_intent: player_recharge_records.payment_intent,
        player_token: player_recharge_records.player_token,
        status: player_recharge_records.status,
        description: player_recharge_records.description,
        created_at: player_recharge_records.created_at,
        // Promotion fields (can be null)
        promotion: {
          id: recharge_promotions.id,
          name: recharge_promotions.name,
          display_name: recharge_promotions.display_name,
          description: recharge_promotions.description,
          promotion_type: recharge_promotions.promotion_type
        }
      })
      .from(player_recharge_records)
      .leftJoin(
        recharge_promotions,
        eq(player_recharge_records.promotion_id, recharge_promotions.id)
      )
      .where(eq(player_recharge_records.user_id, userId))
      .orderBy(desc(player_recharge_records.created_at))
      .limit(limit)
      .offset(offset)

    // Transform the result to match the expected type
    return result.map(row => {
      const { promotion, ...recordRaw } = row
      const record = transformPlayerRechargeRecord(recordRaw)
      // Only include promotion if it exists and has an id (i.e., the join was successful)
      if (promotion && promotion.id) {
        return { ...record, promotion: transformRechargePromotion(promotion) }
      }
      return record
    })
  } catch (error) {
    console.error('Error getting player recharge records with promotion:', error)
    return []
  }
}

/**
 * 根据payment_id获取充值记录（用于webhook验证）
 */
export async function getPlayerRechargeRecordByPaymentId(paymentId: string): Promise<PlayerRechargeRecord | null> {
  try {
    const result = await db
      .select()
      .from(player_recharge_records)
      .where(eq(player_recharge_records.payment_id, paymentId))
      .limit(1)

    return result.length > 0 ? transformPlayerRechargeRecord(result[0]) : null
  } catch (error) {
    console.error('Error getting player recharge record by payment_id:', error)
    return null
  }
}
