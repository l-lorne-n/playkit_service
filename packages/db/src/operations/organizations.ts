/**
 * 组织相关数据库函数
 * 用于管理员后台的组织管理模块
 */

import { db } from "../drizzle"
import { games, unified_wallet } from "../schema/schema"
import { eq, and, isNull, count } from "drizzle-orm"
import { getWallet } from "./unified-wallet"

// ============================================
// 类型定义
// ============================================

export interface WalletSummary {
  ownerId: string
  balance: number
  maxOverdraft: number
  isActive: boolean
}

export interface OwnerSummary {
  ownerId: string
  walletBalance: number
  maxOverdraft: number
  gamesCount: number
  isWalletActive: boolean
}

// ============================================
// 核心功能函数
// ============================================

/**
 * 获取 owner 的游戏数量
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 */
export async function getGamesCountByOwner(ownerId: string): Promise<number> {
  const [result] = await db
    .select({ count: count() })
    .from(games)
    .where(and(
      eq(games.owner_id, ownerId),
      isNull(games.deleted_at)
    ))

  return Number(result?.count || 0)
}

/**
 * 获取 owner 的钱包摘要
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 */
export async function getOwnerWalletSummary(ownerId: string): Promise<WalletSummary | null> {
  const wallet = await getWallet(ownerId)

  if (!wallet) {
    return null
  }

  return {
    ownerId,
    balance: wallet.balance_usd,
    maxOverdraft: wallet.max_overdraft_usd,
    isActive: wallet.is_active
  }
}

/**
 * 获取 owner 的完整摘要（钱包 + 游戏数）
 * @param ownerId - Organization ID (org_xxx) or user ID (user_xxx)
 */
export async function getOwnerFullSummary(ownerId: string): Promise<OwnerSummary> {
  const [walletSummary, gamesCount] = await Promise.all([
    getOwnerWalletSummary(ownerId),
    getGamesCountByOwner(ownerId)
  ])

  return {
    ownerId,
    walletBalance: walletSummary?.balance || 0,
    maxOverdraft: walletSummary?.maxOverdraft || 10,
    gamesCount,
    isWalletActive: walletSummary?.isActive ?? true
  }
}

/**
 * 批量获取多个 owner 的摘要
 * @param ownerIds - Array of owner IDs
 */
export async function getOwnerSummariesBatch(ownerIds: string[]): Promise<Map<string, OwnerSummary>> {
  const summaries = await Promise.all(
    ownerIds.map(ownerId => getOwnerFullSummary(ownerId))
  )

  const map = new Map<string, OwnerSummary>()
  for (const summary of summaries) {
    map.set(summary.ownerId, summary)
  }

  return map
}
