/**
 * Balance Gate — Redis Lua Atomic Pre-Deduct & Post-Adjust
 *
 * Replaces the DB wallet query on the critical path with a single Redis Lua call.
 * Industry pattern from one-api: "pre-deduct estimated cost, post-adjust actual cost."
 *
 * Redis keys:
 *   wallet:balance:{userId}   — mirrors DB balance_usd (synced after billing & recharge)
 *   wallet:blocked:{userId}   — mirrors DB is_ai_blocked (fast Layer 1 check)
 *
 * Flow:
 *   1. preDeductBalance()  — atomic: check blocked + check balance + deduct estimated cost
 *   2. AI call executes
 *   3. postAdjustBalance() — refund overpayment or charge additional (in after())
 *   4. syncBalanceToRedis() — re-sync from DB ledger (in after())
 *   5. setAiBlocked()      — block user if balance critically low (in after())
 */

import { getRedis } from "@playkit/common/redis"
import { db } from "./drizzle"
import { unified_wallet } from "./schema/schema"
import { eq } from "drizzle-orm"

// ============================================================================
// Redis Lua Scripts
// ============================================================================

/**
 * Atomic pre-deduct: 1 Redis call does blocked check + balance check + deduct.
 *
 * KEYS[1] = wallet:balance:{userId}
 * KEYS[2] = wallet:blocked:{userId}
 * ARGV[1] = estimatedCost (in micro-USD string, e.g., "50000" for $0.05)
 * ARGV[2] = overdraftLimit (in micro-USD string)
 *
 * Returns:
 *   1  = ok, pre-deducted
 *   0  = insufficient balance
 *  -1  = no balance data in Redis (need DB fallback)
 *  -2  = blocked (is_ai_blocked)
 */
const LUA_PRE_DEDUCT = `
local blocked = redis.call('GET', KEYS[2])
if blocked == '1' then return -2 end

local balance = redis.call('GET', KEYS[1])
if not balance then return -1 end

local bal = tonumber(balance)
local cost = tonumber(ARGV[1])
local overdraft = tonumber(ARGV[2])

if bal - cost < -overdraft then return 0 end

redis.call('DECRBY', KEYS[1], ARGV[1])
return 1
`

// ============================================================================
// Cost Estimation
// ============================================================================

// Use micro-USD (1 USD = 1,000,000 micro-USD) to avoid floating-point issues in Redis DECRBY
const USD_TO_MICRO = 1_000_000

function usdToMicro(usd: number): number {
  return Math.round(usd * USD_TO_MICRO)
}

function microToUsd(micro: number): number {
  return micro / USD_TO_MICRO
}

/**
 * Estimate request cost based on input text and model pricing.
 * Uses character count / 4 as token approximation (industry standard rough estimate).
 */
export function estimateRequestCost(
  messages: any[],
  template: { input_cost_usd_per_mtok: number | string; output_cost_usd_per_mtok: number | string },
  maxOutputTokens: number = 4096
): number {
  // Approximate input tokens from message text
  let totalChars = 0
  for (const msg of messages) {
    if (typeof msg.content === "string") {
      totalChars += msg.content.length
    } else if (Array.isArray(msg.content)) {
      for (const part of msg.content) {
        if (part.type === "text" && typeof part.text === "string") {
          totalChars += part.text.length
        }
      }
    }
  }
  const estimatedInputTokens = Math.ceil(totalChars / 4) + 10 // +10 for overhead

  const inputPrice = Number(template.input_cost_usd_per_mtok) || 0
  const outputPrice = Number(template.output_cost_usd_per_mtok) || 0

  // Cost = input tokens × price/Mtok + estimated output tokens × price/Mtok
  const inputCost = (estimatedInputTokens / 1_000_000) * inputPrice
  const outputCost = (maxOutputTokens / 1_000_000) * outputPrice

  return inputCost + outputCost
}

// ============================================================================
// Public API
// ============================================================================

export type PreDeductResult = "ok" | "blocked" | "insufficient" | "fallback"

/**
 * Atomic balance check + pre-deduct via Redis Lua.
 * Single Redis call (~1-5ms with co-located Redis, ~170ms with distant Redis).
 */
export async function preDeductBalance(
  userId: string,
  estimatedCostUsd: number,
  overdraftLimitUsd: number
): Promise<PreDeductResult> {
  const startTime = Date.now()
  const costMicro = usdToMicro(estimatedCostUsd)
  const overdraftMicro = usdToMicro(overdraftLimitUsd)

  try {
    console.log(`[BALANCE-GATE] Pre-deduct: userId=${userId.substring(0, 16)}..., estimated=$${estimatedCostUsd.toFixed(6)}, overdraft=$${overdraftLimitUsd}`)

    const redis = getRedis()
    const result = await redis.eval(
      LUA_PRE_DEDUCT,
      2,
      `wallet:balance:${userId}`,
      `wallet:blocked:${userId}`,
      costMicro.toString(),
      overdraftMicro.toString()
    ) as number

    const elapsed = Date.now() - startTime

    switch (result) {
      case 1:
        console.log(`[BALANCE-GATE] Pre-deduct OK (${elapsed}ms): $${estimatedCostUsd.toFixed(6)} reserved`)
        return "ok"
      case 0:
        console.log(`[BALANCE-GATE] Insufficient balance (${elapsed}ms)`)
        return "insufficient"
      case -1:
        console.log(`[BALANCE-GATE] No Redis balance data (${elapsed}ms), need DB fallback`)
        return "fallback"
      case -2:
        console.log(`[BALANCE-GATE] User blocked (${elapsed}ms)`)
        return "blocked"
      default:
        console.error(`[BALANCE-GATE] Unexpected Lua result: ${result}`)
        return "fallback"
    }
  } catch (err) {
    console.error(`[BALANCE-GATE] Redis Lua error (${Date.now() - startTime}ms):`, err)
    return "fallback"
  }
}

/**
 * Post-adjust: refund overpayment or charge additional after actual cost is known.
 * Called in after() — not on critical path.
 */
export async function postAdjustBalance(
  userId: string,
  preDeductedUsd: number,
  actualCostUsd: number
): Promise<void> {
  const diffMicro = usdToMicro(preDeductedUsd) - usdToMicro(actualCostUsd)

  if (diffMicro === 0) return

  try {
    const redis = getRedis()
    const key = `wallet:balance:${userId}`

    if (diffMicro > 0) {
      // Refund: we over-estimated
      await redis.incrby(key, diffMicro)
      console.log(`[BALANCE-GATE] Post-adjust: refunded $${microToUsd(diffMicro).toFixed(6)} to ${userId.substring(0, 16)}...`)
    } else {
      // Additional charge: output exceeded estimate
      await redis.decrby(key, Math.abs(diffMicro))
      console.log(`[BALANCE-GATE] Post-adjust: additional charge $${microToUsd(Math.abs(diffMicro)).toFixed(6)} from ${userId.substring(0, 16)}...`)
    }
  } catch (err) {
    console.error("[BALANCE-GATE] Post-adjust failed (non-fatal):", err)
  }
}

/**
 * Sync DB balance to Redis. Called after billing and recharge.
 * Corrects any drift between Redis and DB ledger.
 */
export async function syncBalanceToRedis(userId: string, balanceUsd: number): Promise<void> {
  try {
    const redis = getRedis()
    const micro = usdToMicro(balanceUsd)
    await redis.set(`wallet:balance:${userId}`, micro.toString(), "EX", 86400)
    console.log(`[BALANCE-GATE] Synced balance to Redis: ${userId.substring(0, 16)}... = $${balanceUsd.toFixed(6)}`)
  } catch (err) {
    console.error("[BALANCE-GATE] Sync balance to Redis failed:", err)
  }
}

/**
 * Set or clear the AI blocked flag. Updates both DB and Redis.
 * DB is the source of truth; Redis is the fast check layer.
 */
export async function setAiBlocked(userId: string, blocked: boolean): Promise<void> {
  try {
    // DB: source of truth
    const startTime = Date.now()
    console.log(`[BALANCE-GATE] Setting is_ai_blocked=${blocked} for ${userId.substring(0, 16)}... (DB + Redis)`)

    await db
      .update(unified_wallet)
      .set({ is_ai_blocked: blocked })
      .where(eq(unified_wallet.owner_id, userId))

    // Redis: fast layer
    const redis = getRedis()
    if (blocked) {
      await redis.set(`wallet:blocked:${userId}`, "1", "EX", 86400)
    } else {
      await redis.del(`wallet:blocked:${userId}`)
    }

    console.log(`[BALANCE-GATE] is_ai_blocked=${blocked} set (${Date.now() - startTime}ms)`)
  } catch (err) {
    console.error("[BALANCE-GATE] setAiBlocked failed:", err)
  }
}
