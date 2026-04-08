/**
 * AI Endpoint Wallet Validation Middleware
 *
 * Handles wallet balance checks based on billing_to (who pays):
 * - player: Check player's wallet
 * - developer: Check game owner's wallet
 *
 * ## 超支规则
 * - 组织钱包 (org_xxx): 允许超支到 -max_overdraft_usd（可配置，默认 -$10）
 * - 开发者上下文 (developer token): 允许超支到 -max_overdraft_usd
 * - 玩家钱包: 允许超支到 -$1（固定）
 */

import { NextResponse } from "next/server"
import { getWallet, getAllowedOverdraft, type UnifiedWallet } from "@playkit/db"
import { getRedis } from "@playkit/db/redis"
import { logImmediately } from "@/lib/log-utils"
import { AIErrors } from "@/lib/ai/response/error-response"
import type { Token, Game } from "@playkit/db"

// ============================================================================
// Wallet Cache: L1 Memory (15s) → L2 Redis (60s) → L3 DB
// Short TTL because balance changes after every AI call (async billing).
// The overdraft limit (-$1 to -$10) provides safety margin for stale reads.
// ============================================================================

const L1_WALLET_TTL_MS = 15_000   // Memory: 15 seconds
const L2_WALLET_TTL_S = 60        // Redis: 60 seconds
const WALLET_CACHE_MAX = 500

interface WalletCacheEntry { data: UnifiedWallet | null; expiresAt: number }
const walletMemCache = new Map<string, WalletCacheEntry>()

async function getCachedWallet(userId: string): Promise<UnifiedWallet | null> {
  // L1: Memory
  const cached = walletMemCache.get(userId)
  if (cached && Date.now() < cached.expiresAt) {
    console.log(`[WALLET-CACHE] L1 hit: ${userId.substring(0, 16)}...`)
    return cached.data
  }

  // L2: Redis
  try {
    const redisStart = Date.now()
    const redis = getRedis()
    const redisData = await redis.get(`auth:wallet:${userId}`)
    if (redisData) {
      console.log(`[WALLET-CACHE] L2 Redis hit (${Date.now() - redisStart}ms)`)
      const wallet = JSON.parse(redisData) as UnifiedWallet | null
      if (walletMemCache.size >= WALLET_CACHE_MAX) {
        const first = walletMemCache.keys().next().value
        if (first) walletMemCache.delete(first)
      }
      walletMemCache.set(userId, { data: wallet, expiresAt: Date.now() + L1_WALLET_TTL_MS })
      return wallet
    }
    console.log(`[WALLET-CACHE] L2 Redis miss (${Date.now() - redisStart}ms)`)
  } catch (err) {
    console.error("[WALLET-CACHE] L2 Redis read failed:", err)
  }

  // L3: DB
  const dbStart = Date.now()
  console.log(`[WALLET-CACHE] Querying DB...`)
  const wallet = await getWallet(userId)
  console.log(`[WALLET-CACHE] DB query completed (${Date.now() - dbStart}ms): found=${!!wallet}`)

  // Backfill L1 + L2
  if (walletMemCache.size >= WALLET_CACHE_MAX) {
    const first = walletMemCache.keys().next().value
    if (first) walletMemCache.delete(first)
  }
  walletMemCache.set(userId, { data: wallet, expiresAt: Date.now() + L1_WALLET_TTL_MS })
  try {
    const redis = getRedis()
    redis.set(`auth:wallet:${userId}`, JSON.stringify(wallet), "EX", L2_WALLET_TTL_S).catch(() => {})
  } catch {}

  return wallet
}

export interface WalletValidationSuccess {
  success: true
  wallet: UnifiedWallet
  walletUserId: string
  effectiveBillingTo: "player" | "developer"
  /** 是否在开发者上下文中（影响超支额度） */
  isDeveloperContext: boolean
}

export interface WalletValidationFailure {
  success: false
  response: NextResponse
}

export type WalletValidationResult = WalletValidationSuccess | WalletValidationFailure

/**
 * Validate wallet balance for AI endpoint usage
 *
 * Performs the following checks:
 * 1. Determine which wallet to check based on billing_to (who pays)
 * 2. Verify wallet exists
 * 3. Verify wallet is active
 * 4. Verify balance is sufficient
 *
 * @param game - The game configuration (null for direct API mode)
 * @param token - The authenticated token
 * @returns WalletValidationResult with wallet data or error response
 */
export async function validateWallet(
  game: Game | null,
  token: Token
): Promise<WalletValidationResult> {
  // 1. Determine who pays and wallet owner
  // Direct API (no game): always developer billing from token creator
  const effectiveBillingTo: "player" | "developer" = game
    ? (game.billing_to || "player") as "player" | "developer"
    : "developer"

  // For developer billing, use game owner's wallet (or token creator for direct API)
  // For player billing, use the token owner's wallet
  const walletUserId = effectiveBillingTo === "developer"
    ? (game ? (game.owner_id || game.user_id) : token.created_by || token.user_uuid)
    : token.user_uuid // player

  console.log(
    `[WALLET] Checking balance for billing_to=${effectiveBillingTo}, userId=${walletUserId}`
  )

  // 2. Check wallet exists
  const wallet = await getCachedWallet(walletUserId)
  if (!wallet) {
    console.error(`[WALLET] Wallet not found for ${walletUserId}`)
    const traceId = await logImmediately({
      userId: token.user_uuid,
      gameId: game?.id ?? "direct-api",
      action: "ai_error",
      details: {
        error: {
          code: effectiveBillingTo === "developer"
            ? "DEVELOPER_WALLET_NOT_FOUND"
            : "PLAYER_WALLET_NOT_FOUND",
          billingTo: effectiveBillingTo,
          walletUserId,
        },
      },
    })

    return {
      success: false,
      response: AIErrors.walletNotFound(effectiveBillingTo, traceId || undefined),
    }
  }

  // 3. Check wallet is active
  if (!wallet.is_active) {
    console.error(`[WALLET] Wallet suspended for ${walletUserId}`)
    const traceId = await logImmediately({
      userId: token.user_uuid,
      gameId: game?.id ?? "direct-api",
      action: "ai_error",
      details: {
        error: {
          code: effectiveBillingTo === "developer"
            ? "DEVELOPER_WALLET_SUSPENDED"
            : "PLAYER_WALLET_SUSPENDED",
          billingTo: effectiveBillingTo,
          walletUserId,
        },
      },
    })

    return {
      success: false,
      response: AIErrors.walletSuspended(effectiveBillingTo, traceId || undefined),
    }
  }

  // 4. Check balance is sufficient (considering overdraft limit)
  const currentBalance = wallet.balance_usd

  // 判断是否是开发者上下文：
  // - 使用 developer token
  // - 或者 billing_to 是 developer（游戏所有者付费）
  const isDeveloperContext = token.token_type === 'developer' || effectiveBillingTo === 'developer'

  // 根据上下文计算允许的超支额度
  const allowedOverdraft = getAllowedOverdraft(walletUserId, wallet, isDeveloperContext)
  const minimumAllowedBalance = -allowedOverdraft

  if (currentBalance <= minimumAllowedBalance) {
    console.error(
      `[WALLET] Insufficient balance for ${walletUserId}: $${currentBalance} (overdraft limit: -$${allowedOverdraft})`
    )
    const traceId = await logImmediately({
      userId: token.user_uuid,
      gameId: game?.id ?? "direct-api",
      action: "ai_error",
      details: {
        error: {
          code: effectiveBillingTo === "developer"
            ? "INSUFFICIENT_DEVELOPER_BALANCE"
            : "PLAYER_INSUFFICIENT_CREDIT",
          billingTo: effectiveBillingTo,
          currentBalance,
          overdraftLimit: allowedOverdraft,
          isDeveloperContext,
        },
      },
    })

    return {
      success: false,
      response: AIErrors.insufficientBalance(effectiveBillingTo, traceId || undefined),
    }
  }

  // 5. Check token spending limit (for tokens with available_balance_usd set)
  if (token.available_balance_usd !== null && token.available_balance_usd !== undefined) {
    const tokenBalance = parseFloat(token.available_balance_usd)
    if (tokenBalance <= 0) {
      const walletHasBalance = currentBalance > minimumAllowedBalance
      console.warn(
        `[WALLET] Token spending limit exhausted for token ${token.id}: $${tokenBalance.toFixed(6)} (wallet has balance: ${walletHasBalance})`
      )
      const traceId = await logImmediately({
        userId: token.user_uuid,
        gameId: game?.id ?? "direct-api",
        action: "ai_error",
        details: {
          error: {
            code: "TOKEN_SPENDING_LIMIT_REACHED",
            tokenId: token.id,
            tokenBalance,
            walletHasBalance,
            walletBalance: currentBalance,
          },
        },
      })

      return {
        success: false,
        response: AIErrors.tokenSpendingLimitReached(walletHasBalance, traceId || undefined),
      }
    }
  }

  console.log(
    `[WALLET] Balance OK: $${currentBalance.toFixed(6)} for ${walletUserId} (overdraft limit: -$${allowedOverdraft})`
  )

  return {
    success: true,
    wallet,
    walletUserId,
    effectiveBillingTo,
    isDeveloperContext,
  }
}

/**
 * Get the wallet owner ID based on billing_to (who pays)
 */
export function getWalletOwnerId(game: Game, token: Token): string {
  const billingTo = (game.billing_to || "player") as "player" | "developer"
  return billingTo === "developer"
    ? (game.owner_id || game.user_id)
    : token.user_uuid
}
