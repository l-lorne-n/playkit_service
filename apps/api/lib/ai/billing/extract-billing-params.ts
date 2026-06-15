/**
 * Helper functions to extract billing parameters from domain objects.
 *
 * These bridge the gap between domain objects (Game, Token, PlatformModelTemplate)
 * and the decoupled billing interfaces (PricingInfo, BillingTarget, TokenLimit).
 *
 * Usage: Call these in route handlers / core handlers before passing to recordUsageAndCharge.
 */

import { getTokenOwnerId, type PlatformModelTemplate, type Token, type Game } from "@playkit/db"

/**
 * Pricing information extracted from a PlatformModelTemplate.
 * Contains everything needed for cost calculation.
 */
export interface PricingInfo {
  templateId: string
  provider: string
  billingMode: "token" | "call" | "hybrid"
  billingEnabled: boolean
  inputCostUsdPerMtok: number
  outputCostUsdPerMtok: number
  usdCostPerCall: number
}

/**
 * Billing target information extracted from Game and Token.
 * Determines who pays and how.
 */
export interface BillingTarget {
  billingTo: "player" | "developer"
  playerId: string
  ownerId: string
  gameId: string | null
  channelType: string | null
  discountRate: number
  isDeveloperContext: boolean
  /** Amount pre-deducted via Redis Lua balance gate (for post-adjust) */
  preDeductedAmount?: number
  /** Overdraft limit used in pre-deduct (for block threshold check) */
  overdraftLimit?: number
}

/**
 * Token spending limit (for any token with available_balance_usd set).
 */
export interface TokenLimit {
  tokenId: string
}

/**
 * Extract pricing information from a PlatformModelTemplate.
 */
export function extractPricing(template: PlatformModelTemplate): PricingInfo {
  return {
    templateId: template.id,
    provider: template.provider,
    billingMode: (template.billing_mode as "token" | "call" | "hybrid") || "token",
    billingEnabled: template.billing_enabled ?? false,
    inputCostUsdPerMtok: Number(template.input_cost_usd_per_mtok) || 0,
    outputCostUsdPerMtok: Number(template.output_cost_usd_per_mtok) || 0,
    usdCostPerCall: Number(template.usd_cost_per_call) || 0,
  }
}

/**
 * Extract billing target from Game (nullable) and Token.
 *
 * When game is null (Direct API), defaults to developer billing
 * with the token owner as the payer.
 */
export function extractBilling(game: Game | null, token: Token): BillingTarget {
  const billingTo = (game?.billing_to || "developer") as "player" | "developer"
  const ownerId = game?.owner_id ?? getTokenOwnerId(token)

  // 折扣率必须是有限正数：负值或 NaN 会让成本变成负数（变相充值）
  const rawDiscount = Number(game?.discount_rate)
  const discountRate = Number.isFinite(rawDiscount) && rawDiscount > 0 ? rawDiscount : 1.0

  // Overdraft tier follows the CHARGED wallet, not the token type: developer
  // billing (owner/org wallet) or an org_ wallet gets the higher tier; a player
  // paying their own personal wallet gets the $1 tier.
  const chargedWalletOwner = billingTo === "developer" ? ownerId : token.user_uuid

  return {
    billingTo,
    playerId: token.user_uuid,
    ownerId,
    gameId: game?.id || null,
    channelType: (game as any)?.channel_type || null,
    discountRate,
    isDeveloperContext: billingTo === "developer" || chargedWalletOwner.startsWith("org_"),
  }
}

/**
 * Extract token spending limit if applicable.
 * Returns TokenLimit for any token that has available_balance_usd set (non-NULL).
 * NULL balance means unlimited — no spending cap enforced.
 */
export function extractTokenLimit(token: Token): TokenLimit | undefined {
  if (token.available_balance_usd !== null && token.available_balance_usd !== undefined) {
    return { tokenId: token.id }
  }
  return undefined
}
