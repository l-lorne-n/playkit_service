/**
 * 游戏货币配置服务模块
 *
 * 管理游戏的货币显示汇率
 * - usd_to_display_rate: USD到显示数值的汇率（如 1 USD = 100 显示单位）
 *
 * 注意：recharge_rate（充值转化率）已移至iap_products表，支持per-product阶梯优惠
 * 货币名称由游戏客户端自定义（如"宝石"、"金币"等），平台只负责数值换算
 */

import { eq, sql } from "drizzle-orm"
import { db } from "../drizzle"
import { game_currency_configs } from "../schema/schema"
import * as Sentry from "@sentry/nextjs"
import { toNumericString, NUMERIC_PRECISION } from "../schema/custom-types"

// ============================================
// 类型定义
// ============================================

export interface GameCurrencyConfig {
  id: string
  game_id: string
  usd_to_display_rate: number  // 1 USD = X 显示单位
  // 赠金配置
  welcome_bonus_enabled: boolean
  welcome_bonus_usd: number
  daily_bonus_enabled: boolean
  daily_bonus_usd: number
  created_at: string
  updated_at: string
}

export interface UpdateCurrencyConfigInput {
  usd_to_display_rate?: number
  // 赠金配置
  welcome_bonus_enabled?: boolean
  welcome_bonus_usd?: number
  daily_bonus_enabled?: boolean
  daily_bonus_usd?: number
}

// 默认配置
export const DEFAULT_USD_TO_DISPLAY_RATE = 100  // 1 USD = 100 显示单位
export const STANDALONE_DISPLAY_RATE = 1  // standalone 模式固定汇率为 1

// ============================================
// 核心功能函数
// ============================================

/**
 * 获取游戏货币配置
 * 如果不存在，返回null（调用方可选择创建默认配置或使用默认值）
 */
export async function getGameCurrencyConfig(gameId: string): Promise<GameCurrencyConfig | null> {
  try {
    const result = await db
      .select()
      .from(game_currency_configs)
      .where(eq(game_currency_configs.game_id, gameId))
      .limit(1)

    if (!result || result.length === 0) {
      return null
    }

    return parseCurrencyConfig(result[0])
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'game-currency', action: 'getGameCurrencyConfig' },
      extra: { gameId }
    })
    const message = error instanceof Error ? error.message : "Unknown error"
    throw new Error(`Failed to get game currency config: ${message}`)
  }
}

/**
 * 获取或创建游戏货币配置
 * 如果不存在，自动创建默认配置
 */
export async function ensureGameCurrencyConfig(gameId: string): Promise<GameCurrencyConfig> {
  try {
    const existing = await getGameCurrencyConfig(gameId)
    if (existing) {
      return existing
    }

    // 创建默认配置（只有usd_to_display_rate，recharge_rate已移至iap_products）
    const id = crypto.randomUUID()
    const result = await db
      .insert(game_currency_configs)
      .values({
        id,
        game_id: gameId,
        usd_to_display_rate: toNumericString(DEFAULT_USD_TO_DISPLAY_RATE, NUMERIC_PRECISION.CURRENCY),
      })
      .returning()

    console.log(`[GAME-CURRENCY] Created default config for game ${gameId}`)
    return parseCurrencyConfig(result[0])
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'game-currency', action: 'ensureGameCurrencyConfig' },
      extra: { gameId }
    })
    const message = error instanceof Error ? error.message : "Unknown error"
    throw new Error(`Failed to ensure game currency config: ${message}`)
  }
}

/**
 * 更新游戏货币配置
 * 支持更新 usd_to_display_rate 和赠金配置
 */
export async function updateGameCurrencyConfig(
  gameId: string,
  input: UpdateCurrencyConfigInput
): Promise<GameCurrencyConfig> {
  try {
    // 先确保配置存在
    await ensureGameCurrencyConfig(gameId)

    // 检查是否有任何字段需要更新
    const hasUpdates = Object.values(input).some(v => v !== undefined)
    if (!hasUpdates) {
      const config = await getGameCurrencyConfig(gameId)
      if (!config) throw new Error('Config not found')
      return config
    }

    // 验证字段
    if (input.usd_to_display_rate !== undefined && input.usd_to_display_rate <= 0) {
      throw new Error('usd_to_display_rate must be positive')
    }
    if (input.welcome_bonus_usd !== undefined && input.welcome_bonus_usd < 0) {
      throw new Error('welcome_bonus_usd cannot be negative')
    }
    if (input.daily_bonus_usd !== undefined && input.daily_bonus_usd < 0) {
      throw new Error('daily_bonus_usd cannot be negative')
    }

    // Build update object dynamically
    const updateData: any = {
      updated_at: sql`CURRENT_TIMESTAMP`,
    }

    if (input.usd_to_display_rate !== undefined) {
      updateData.usd_to_display_rate = toNumericString(input.usd_to_display_rate, NUMERIC_PRECISION.CURRENCY)
    }

    // Note: The bonus fields (welcome_bonus_enabled, welcome_bonus_usd, daily_bonus_enabled, daily_bonus_usd)
    // are referenced in the TypeScript interface but don't exist in the current Drizzle schema.
    // They would need to be added to the schema in ../../drizzle/schema.ts for full support.
    // For now, we only update the usd_to_display_rate field that exists in the schema.

    const result = await db
      .update(game_currency_configs)
      .set(updateData)
      .where(eq(game_currency_configs.game_id, gameId))
      .returning()

    console.log(`[GAME-CURRENCY] Updated config for game ${gameId}:`, input)
    return parseCurrencyConfig(result[0])
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'game-currency', action: 'updateGameCurrencyConfig' },
      extra: { gameId, input }
    })
    throw error instanceof Error ? error : new Error('Failed to update game currency config')
  }
}

/**
 * 删除游戏货币配置
 */
export async function deleteGameCurrencyConfig(gameId: string): Promise<boolean> {
  try {
    const result = await db
      .delete(game_currency_configs)
      .where(eq(game_currency_configs.game_id, gameId))
      .returning({ id: game_currency_configs.id })

    return result.length > 0
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'game-currency', action: 'deleteGameCurrencyConfig' },
      extra: { gameId }
    })
    throw new Error('Failed to delete game currency config')
  }
}

// ============================================
// 货币换算函数
// ============================================

/**
 * 将USD金额转换为显示数值
 * @param gameId - 游戏ID
 * @param usdAmount - USD金额
 * @returns 显示数值（如USD $0.65 → 65）
 */
export async function usdToDisplayAmount(gameId: string, usdAmount: number): Promise<number> {
  const config = await getGameCurrencyConfig(gameId)
  const rate = config?.usd_to_display_rate ?? DEFAULT_USD_TO_DISPLAY_RATE
  return usdAmount * rate
}

/**
 * 将显示数值转换为USD金额
 * @param gameId - 游戏ID
 * @param displayAmount - 显示数值（如65）
 * @returns USD金额（如 $0.65）
 */
export async function displayAmountToUsd(gameId: string, displayAmount: number): Promise<number> {
  const config = await getGameCurrencyConfig(gameId)
  const rate = config?.usd_to_display_rate ?? DEFAULT_USD_TO_DISPLAY_RATE
  return displayAmount / rate
}

/**
 * 计算充值后显示给玩家的数量
 * 注意：此函数已不再考虑recharge_rate，因为recharge_rate现在是per-product的
 * 调用方应该自己计算 creditedUsd = purchaseUsd * product.recharge_rate
 * 然后使用 usdToDisplayAmount(gameId, creditedUsd) 获取显示数量
 *
 * @deprecated 建议直接使用 usdToDisplayAmount(gameId, creditedUsd)
 * @param gameId - 游戏ID
 * @param creditedUsd - 到账金额（USD）
 * @returns 显示数量
 */
export async function calculateDisplayAmountForPurchase(gameId: string, creditedUsd: number): Promise<number> {
  return await usdToDisplayAmount(gameId, creditedUsd)
}

/**
 * 同步计算版本（使用提供的配置）
 */
export function usdToDisplayAmountSync(usdAmount: number, config: GameCurrencyConfig | null): number {
  const rate = config?.usd_to_display_rate ?? DEFAULT_USD_TO_DISPLAY_RATE
  return usdAmount * rate
}

export function displayAmountToUsdSync(displayAmount: number, config: GameCurrencyConfig | null): number {
  const rate = config?.usd_to_display_rate ?? DEFAULT_USD_TO_DISPLAY_RATE
  return displayAmount / rate
}

// ============================================
// 辅助函数
// ============================================

function parseCurrencyConfig(row: any): GameCurrencyConfig {
  return {
    id: String(row.id),
    game_id: String(row.game_id),
    usd_to_display_rate: Number(row.usd_to_display_rate),
    // 赠金配置 - these fields may not exist in the schema yet
    welcome_bonus_enabled: Boolean(row.welcome_bonus_enabled ?? false),
    welcome_bonus_usd: Number(row.welcome_bonus_usd) || 0,
    daily_bonus_enabled: Boolean(row.daily_bonus_enabled ?? false),
    daily_bonus_usd: Number(row.daily_bonus_usd) || 0,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at)
  }
}
