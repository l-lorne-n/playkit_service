/**
 * 游戏赠金服务模块
 *
 * 管理游戏的首次登录赠金和每日登录赠金
 *
 * ## 渠道差异
 * - Standalone渠道：赠金充入 unified_wallet + exclusive_balance（专属余额）
 * - 非Standalone渠道：赠金直接充入 channel_wallet（天然隔离）
 *
 * ## 赠金类型
 * - 首次登录赠金（welcome_bonus）：玩家首次进入游戏时发放，仅一次
 * - 每日登录赠金（daily_bonus）：玩家每天首次进入游戏时发放
 *
 * ## 与 PlayKit 每日赠金的区别
 * - PlayKit每日$0.50：充入通用余额，不具有 exclusive 属性
 * - 开发者配置的赠金：充入专属余额，仅能用于该特定游戏
 */

import { eq, and, sql, desc } from "drizzle-orm"
import { db } from "../drizzle"
import { game_currency_configs } from "../schema/schema"
import * as Sentry from "@sentry/nextjs"
import { addExclusiveBalance } from "./exclusive-balance"
import { rechargeChannelWallet, ensureChannelWallet } from "./channel-wallet"
import { ensureWallet, getWallet } from "./unified-wallet"

// ============================================
// 类型定义
// ============================================

export interface GameBonusConfig {
  welcomeBonusEnabled: boolean
  welcomeBonusUsd: number
  dailyBonusEnabled: boolean
  dailyBonusUsd: number
}

export interface PlayerGameBonus {
  id: string
  user_id: string
  game_id: string
  welcome_bonus_granted_at: string | null
  welcome_bonus_usd: number | null
  last_daily_bonus_at: string | null
  daily_bonus_usd: number | null
  wallet_type: 'unified' | 'channel'
  created_at: string
  updated_at: string
}

export interface BonusGrantResult {
  type: 'welcome' | 'daily'
  granted: boolean
  amountUsd: number
  walletType: 'unified' | 'channel'
  /** standalone渠道的开发者赠金为true */
  isExclusive: boolean
  /** 如果未发放，说明原因 */
  reason?: string
}

// ============================================
// 配置获取
// ============================================

/**
 * 获取游戏的赠金配置
 *
 * Note: Using raw SQL because bonus columns are not yet in the Drizzle schema
 */
export async function getGameBonusConfig(gameId: string): Promise<GameBonusConfig> {
  try {
    // TODO: Add bonus columns to Drizzle schema and use query builder
    const result = await db.execute<{
      welcome_bonus_enabled: boolean | null
      welcome_bonus_usd: string | null
      daily_bonus_enabled: boolean | null
      daily_bonus_usd: string | null
    }>(sql`
      SELECT welcome_bonus_enabled, welcome_bonus_usd, daily_bonus_enabled, daily_bonus_usd
      FROM game_currency_configs
      WHERE game_id = ${gameId}
      LIMIT 1
    `)

    if (!result || result.length === 0) {
      // 默认配置：均禁用
      return {
        welcomeBonusEnabled: false,
        welcomeBonusUsd: 0,
        dailyBonusEnabled: false,
        dailyBonusUsd: 0
      }
    }

    const config = result[0]
    return {
      welcomeBonusEnabled: Boolean(config.welcome_bonus_enabled),
      welcomeBonusUsd: Number(config.welcome_bonus_usd) || 0,
      dailyBonusEnabled: Boolean(config.daily_bonus_enabled),
      dailyBonusUsd: Number(config.daily_bonus_usd) || 0
    }
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'game-bonus', action: 'getGameBonusConfig' },
      extra: { gameId }
    })
    // 出错时返回默认配置
    return {
      welcomeBonusEnabled: false,
      welcomeBonusUsd: 0,
      dailyBonusEnabled: false,
      dailyBonusUsd: 0
    }
  }
}

/**
 * 更新游戏的赠金配置
 */
export async function updateGameBonusConfig(
  gameId: string,
  config: Partial<GameBonusConfig>
): Promise<void> {
  try {
    // 确保配置记录存在
    const existing = await db
      .select({ id: game_currency_configs.id })
      .from(game_currency_configs)
      .where(eq(game_currency_configs.game_id, gameId))
      .limit(1)

    if (!existing || existing.length === 0) {
      // 创建默认配置
      const id = crypto.randomUUID()
      await db
        .insert(game_currency_configs)
        .values({
          id,
          game_id: gameId,
          usd_to_display_rate: '100'
        })
    }

    // 构建更新对象
    const updateData: any = {
      updated_at: sql`CURRENT_TIMESTAMP`
    }

    if (config.welcomeBonusEnabled !== undefined) {
      updateData.welcome_bonus_enabled = config.welcomeBonusEnabled
    }
    if (config.welcomeBonusUsd !== undefined) {
      updateData.welcome_bonus_usd = config.welcomeBonusUsd.toString()
    }
    if (config.dailyBonusEnabled !== undefined) {
      updateData.daily_bonus_enabled = config.dailyBonusEnabled
    }
    if (config.dailyBonusUsd !== undefined) {
      updateData.daily_bonus_usd = config.dailyBonusUsd.toString()
    }

    // 更新赠金配置
    await db
      .update(game_currency_configs)
      .set(updateData)
      .where(eq(game_currency_configs.game_id, gameId))

    console.log(`[GAME-BONUS] Updated bonus config for game ${gameId}:`, config)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'game-bonus', action: 'updateGameBonusConfig' },
      extra: { gameId, config }
    })
    throw new Error('Failed to update game bonus config')
  }
}

// ============================================
// 赠金状态追踪
// ============================================

/**
 * 获取玩家在某游戏的赠金状态
 *
 * Note: This function uses raw SQL because the player_game_bonuses table
 * is not yet defined in the Drizzle schema. Once the table is added to
 * ../../drizzle/schema.ts, this should be migrated to use Drizzle ORM.
 */
export async function getPlayerGameBonus(
  userId: string,
  gameId: string
): Promise<PlayerGameBonus | null> {
  try {
    // TODO: Replace with Drizzle query once player_game_bonuses is added to schema
    // const result = await db
    //   .select()
    //   .from(player_game_bonuses)
    //   .where(and(
    //     eq(player_game_bonuses.user_id, userId),
    //     eq(player_game_bonuses.game_id, gameId)
    //   ))
    //   .limit(1)

    const result = await db.execute(sql`
      SELECT * FROM player_game_bonuses
      WHERE user_id = ${userId} AND game_id = ${gameId}
      LIMIT 1
    `)

    const rows = result as any[]
    return rows.length > 0 ? parsePlayerGameBonus(rows[0]) : null
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'game-bonus', action: 'getPlayerGameBonus' },
      extra: { userId, gameId }
    })
    return null
  }
}

/**
 * 获取玩家的所有游戏赠金记录（管理员用）
 *
 * Note: This function uses raw SQL because the player_game_bonuses table
 * is not yet defined in the Drizzle schema.
 */
export async function getAllPlayerGameBonuses(
  userId: string
): Promise<PlayerGameBonus[]> {
  try {
    // TODO: Replace with Drizzle query once player_game_bonuses is added to schema
    // const result = await db
    //   .select()
    //   .from(player_game_bonuses)
    //   .where(eq(player_game_bonuses.user_id, userId))
    //   .orderBy(desc(player_game_bonuses.updated_at))

    const result = await db.execute(sql`
      SELECT * FROM player_game_bonuses
      WHERE user_id = ${userId}
      ORDER BY updated_at DESC
    `)

    const rows = result as any[]
    return rows.map(parsePlayerGameBonus)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'game-bonus', action: 'getAllPlayerGameBonuses' },
      extra: { userId }
    })
    return []
  }
}

/**
 * 确保玩家赠金记录存在
 *
 * Note: This function uses raw SQL because the player_game_bonuses table
 * is not yet defined in the Drizzle schema.
 */
async function ensurePlayerGameBonus(
  userId: string,
  gameId: string,
  walletType: 'unified' | 'channel'
): Promise<PlayerGameBonus> {
  const existing = await getPlayerGameBonus(userId, gameId)
  if (existing) {
    return existing
  }

  const id = crypto.randomUUID()

  // TODO: Replace with Drizzle query once player_game_bonuses is added to schema
  // const result = await db
  //   .insert(player_game_bonuses)
  //   .values({
  //     id,
  //     user_id: userId,
  //     game_id: gameId,
  //     wallet_type: walletType
  //   })
  //   .returning()

  const result = await db.execute(sql`
    INSERT INTO player_game_bonuses (id, user_id, game_id, wallet_type)
    VALUES (${id}, ${userId}, ${gameId}, ${walletType})
    RETURNING *
  `)

  const rows = result as any[]
  return parsePlayerGameBonus(rows[0])
}

// ============================================
// 赠金发放
// ============================================

/**
 * 检查并发放首次登录赠金
 *
 * @param userId - 玩家ID
 * @param gameId - 游戏ID
 * @param isStandalone - 是否为standalone渠道
 */
export async function checkAndGrantWelcomeBonus(
  userId: string,
  gameId: string,
  isStandalone: boolean
): Promise<BonusGrantResult | null> {
  try {
    // 1. 获取赠金配置
    const config = await getGameBonusConfig(gameId)

    if (!config.welcomeBonusEnabled || config.welcomeBonusUsd <= 0) {
      return null // 未启用或金额为0
    }

    // 2. 检查是否已领取
    const bonusRecord = await getPlayerGameBonus(userId, gameId)
    if (bonusRecord?.welcome_bonus_granted_at) {
      return {
        type: 'welcome',
        granted: false,
        amountUsd: 0,
        walletType: isStandalone ? 'unified' : 'channel',
        isExclusive: isStandalone,
        reason: 'already_granted'
      }
    }

    // 3. 发放赠金
    const walletType = isStandalone ? 'unified' : 'channel'
    const amountUsd = config.welcomeBonusUsd

    if (isStandalone) {
      // Standalone: 充入 unified_wallet + exclusive_balance
      const wallet = await ensureWallet(userId)
      await addExclusiveBalance(wallet.id, gameId, amountUsd, { bonusType: 'welcome' })
    } else {
      // 非Standalone: 充入 channel_wallet
      await rechargeChannelWallet(gameId, userId, amountUsd, {
        description: 'Welcome bonus',
        metadata: { bonus_type: 'welcome' }
      })
    }

    // 4. 记录发放状态
    await ensurePlayerGameBonus(userId, gameId, walletType)

    // TODO: Replace with Drizzle query once player_game_bonuses is added to schema
    // await db
    //   .update(player_game_bonuses)
    //   .set({
    //     welcome_bonus_granted_at: sql`NOW()`,
    //     welcome_bonus_usd: amountUsd.toString(),
    //     updated_at: sql`NOW()`
    //   })
    //   .where(and(
    //     eq(player_game_bonuses.user_id, userId),
    //     eq(player_game_bonuses.game_id, gameId)
    //   ))

    await db.execute(sql`
      UPDATE player_game_bonuses
      SET welcome_bonus_granted_at = NOW(),
          welcome_bonus_usd = ${amountUsd},
          updated_at = NOW()
      WHERE user_id = ${userId} AND game_id = ${gameId}
    `)

    console.log(
      `[GAME-BONUS] Granted welcome bonus $${amountUsd.toFixed(4)} ` +
      `to user ${userId} for game ${gameId} (${walletType})`
    )

    return {
      type: 'welcome',
      granted: true,
      amountUsd,
      walletType,
      isExclusive: isStandalone
    }
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'game-bonus', action: 'checkAndGrantWelcomeBonus' },
      extra: { userId, gameId, isStandalone }
    })
    console.error(`[GAME-BONUS] Failed to grant welcome bonus:`, error)
    return null
  }
}

/**
 * 检查并发放每日登录赠金
 *
 * @param userId - 玩家ID
 * @param gameId - 游戏ID
 * @param isStandalone - 是否为standalone渠道
 */
export async function checkAndGrantDailyBonus(
  userId: string,
  gameId: string,
  isStandalone: boolean
): Promise<BonusGrantResult | null> {
  try {
    // 1. 获取赠金配置
    const config = await getGameBonusConfig(gameId)

    if (!config.dailyBonusEnabled || config.dailyBonusUsd <= 0) {
      return null // 未启用或金额为0
    }

    // 2. 检查今日是否已领取
    const today = new Date().toISOString().split('T')[0]
    const bonusRecord = await getPlayerGameBonus(userId, gameId)

    if (bonusRecord?.last_daily_bonus_at) {
      const lastBonusDate = bonusRecord.last_daily_bonus_at.split('T')[0]
      if (lastBonusDate === today) {
        return {
          type: 'daily',
          granted: false,
          amountUsd: 0,
          walletType: isStandalone ? 'unified' : 'channel',
          isExclusive: isStandalone,
          reason: 'already_granted_today'
        }
      }
    }

    // 3. 发放赠金
    const walletType = isStandalone ? 'unified' : 'channel'
    const amountUsd = config.dailyBonusUsd

    if (isStandalone) {
      // Standalone: 充入 unified_wallet + exclusive_balance
      const wallet = await ensureWallet(userId)
      await addExclusiveBalance(wallet.id, gameId, amountUsd, { bonusType: 'daily' })
    } else {
      // 非Standalone: 充入 channel_wallet
      await rechargeChannelWallet(gameId, userId, amountUsd, {
        description: 'Daily bonus',
        metadata: { bonus_type: 'daily', date: today }
      })
    }

    // 4. 记录发放状态
    await ensurePlayerGameBonus(userId, gameId, walletType)

    // TODO: Replace with Drizzle query once player_game_bonuses is added to schema
    // await db
    //   .update(player_game_bonuses)
    //   .set({
    //     last_daily_bonus_at: sql`${today}::date`,
    //     daily_bonus_usd: amountUsd.toString(),
    //     updated_at: sql`NOW()`
    //   })
    //   .where(and(
    //     eq(player_game_bonuses.user_id, userId),
    //     eq(player_game_bonuses.game_id, gameId)
    //   ))

    await db.execute(sql`
      UPDATE player_game_bonuses
      SET last_daily_bonus_at = ${today}::date,
          daily_bonus_usd = ${amountUsd},
          updated_at = NOW()
      WHERE user_id = ${userId} AND game_id = ${gameId}
    `)

    console.log(
      `[GAME-BONUS] Granted daily bonus $${amountUsd.toFixed(4)} ` +
      `to user ${userId} for game ${gameId} (${walletType})`
    )

    return {
      type: 'daily',
      granted: true,
      amountUsd,
      walletType,
      isExclusive: isStandalone
    }
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'game-bonus', action: 'checkAndGrantDailyBonus' },
      extra: { userId, gameId, isStandalone }
    })
    console.error(`[GAME-BONUS] Failed to grant daily bonus:`, error)
    return null
  }
}

/**
 * 检查并发放所有适用的赠金（首次 + 每日）
 *
 * 便捷方法，在 player-info 接口中调用
 */
export async function checkAndGrantAllBonuses(
  userId: string,
  gameId: string,
  isStandalone: boolean
): Promise<{
  welcome: BonusGrantResult | null
  daily: BonusGrantResult | null
}> {
  const [welcome, daily] = await Promise.all([
    checkAndGrantWelcomeBonus(userId, gameId, isStandalone),
    checkAndGrantDailyBonus(userId, gameId, isStandalone)
  ])

  return { welcome, daily }
}

// ============================================
// 辅助函数
// ============================================

function parsePlayerGameBonus(row: Record<string, unknown>): PlayerGameBonus {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    game_id: String(row.game_id),
    welcome_bonus_granted_at: row.welcome_bonus_granted_at ? String(row.welcome_bonus_granted_at) : null,
    welcome_bonus_usd: row.welcome_bonus_usd ? Number(row.welcome_bonus_usd) : null,
    last_daily_bonus_at: row.last_daily_bonus_at ? String(row.last_daily_bonus_at) : null,
    daily_bonus_usd: row.daily_bonus_usd ? Number(row.daily_bonus_usd) : null,
    wallet_type: String(row.wallet_type) as 'unified' | 'channel',
    created_at: String(row.created_at),
    updated_at: String(row.updated_at)
  }
}
