/**
 * 用户积分相关功能
 *
 * 已迁移到 unified_wallet 系统
 * 此文件保留向后兼容的函数签名，内部调用 unified-wallet 模块
 */

import {
  ensureWallet,
  getWallet,
  checkBalance,
  rechargeWallet,
  chargeWallet,
  refreshDailyCredits as walletRefreshDailyCredits,
  DAILY_GIFT_USD,
  DAILY_GIFT_THRESHOLD,
} from "./unified-wallet"

// 重新导出常量（保持向后兼容）
export const DEFAULT_CREDITS = DAILY_GIFT_USD  // 新用户默认获得的 USD 余额
export const DAILY_REFRESH_CREDITS = DAILY_GIFT_USD  // 每日刷新额度

// 兼容旧接口的类型
export interface UserCredit {
  id: string
  user_id: string
  credits: number  // 实际上是 balance_usd
  last_refresh_date: string | null
  created_at: string
  updated_at: string
}

/**
 * 获取用户积分
 * 已迁移：查询 unified_wallet 表
 *
 * 注意：不再自动触发每日刷新，调用方应在适当时机（如登录、dashboard加载）
 * 单独调用 refreshDailyCredits()
 */
export async function getUserCredits(userId: string): Promise<UserCredit> {
  console.log("[DATABASE] getUserCredits called for user:", userId)

  const wallet = await ensureWallet(userId)

  console.log("[DATABASE] getUserCredits returning wallet data:", wallet)

  // 转换为兼容旧接口的格式
  return {
    id: wallet.id,
    user_id: wallet.user_id,
    credits: wallet.balance_usd,
    last_refresh_date: wallet.last_daily_refresh,
    created_at: wallet.created_at,
    updated_at: wallet.updated_at,
  }
}

/**
 * 扣减用户积分
 * 已迁移：操作 unified_wallet 表
 */
export async function deductUserCredits(
  userId: string,
  amount: number,
  description?: string,
  gameId?: string,
  tokenId?: string,
): Promise<UserCredit> {
  const numericAmount = Number(amount)

  const result = await chargeWallet(userId, numericAmount, {
    gameId: gameId || '',
    modelUsageId: tokenId || '',
    modelName: 'legacy_credits',
    provider: 'system',
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    description: description || `Credit deduction: ${numericAmount}`,
  })

  if (!result.success) {
    throw new Error(result.error || "Failed to deduct credits")
  }

  // 获取更新后的钱包数据
  const wallet = await getWallet(userId)
  if (!wallet) {
    throw new Error("User credit record not found")
  }

  return {
    id: wallet.id,
    user_id: wallet.user_id,
    credits: wallet.balance_usd,
    last_refresh_date: wallet.last_daily_refresh,
    created_at: wallet.created_at,
    updated_at: wallet.updated_at,
  }
}

/**
 * 增加用户积分
 * 已迁移：操作 unified_wallet 表
 */
export async function addUserCredits(
  userId: string,
  amount: number,
  description?: string,
  transactionType = "add",
  skipTransaction = false,
): Promise<UserCredit> {
  const numericAmount = Number(amount)

  const wallet = await rechargeWallet(userId, numericAmount, {
    paymentMethod: transactionType,
    description: description || `Credit added: ${numericAmount}`,
  })

  return {
    id: wallet.id,
    user_id: wallet.user_id,
    credits: wallet.balance_usd,
    last_refresh_date: wallet.last_daily_refresh,
    created_at: wallet.created_at,
    updated_at: wallet.updated_at,
  }
}

/**
 * 每日刷新积分
 * 已迁移：调用 unified_wallet 的 refreshDailyCredits
 *
 * 规则：每日赠送 0.5 USD，仅当余额 < 0.5 USD 时
 */
export async function refreshDailyCredits(userId: string): Promise<{
  refreshed: boolean;
  message: string;
  balanceBefore: number;
  balanceAfter: number;
}> {
  console.log("[DATABASE] refreshDailyCredits called for user:", userId)
  return walletRefreshDailyCredits(userId)
}

/**
 * @deprecated 已弃用，改为每日刷新机制
 * 保留此函数以保持向后兼容
 */
export async function refreshMonthlyCredits(userId: string): Promise<void> {
  // 重定向到每日刷新
  await refreshDailyCredits(userId)
}

/**
 * 检查用户积分是否足够
 * 已迁移：调用 unified_wallet 的 checkBalance
 *
 * 注意：不再自动触发每日刷新
 */
export async function checkUserCredits(userId: string, amount: number): Promise<boolean> {
  return checkBalance(userId, amount)
}
