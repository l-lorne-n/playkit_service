/**
 * AI Endpoint Wallet Context Middleware
 *
 * Determines billing context (who pays, overdraft limit) without querying DB.
 * Actual balance checking is now handled by Redis Lua in balance-gate.ts.
 *
 * ## Overdraft rules
 * - Organization wallets (org_xxx): max_overdraft_usd (default $10, configurable)
 * - Developer context (developer token): max_overdraft_usd (default $10)
 * - Player wallets: Fixed $1
 */

import { NextResponse } from "next/server"
import { getTokenOwnerId, type Token, type Game } from "@playkit/db"

// Default overdraft limits (used when wallet data not available)
const DEFAULT_DEVELOPER_OVERDRAFT_USD = 10
const PLAYER_MAX_OVERDRAFT_USD = 1

export interface WalletValidationSuccess {
  success: true
  walletUserId: string
  effectiveBillingTo: "player" | "developer"
  isDeveloperContext: boolean
  overdraftLimit: number
}

export interface WalletValidationFailure {
  success: false
  response: NextResponse
}

export type WalletValidationResult = WalletValidationSuccess | WalletValidationFailure

/**
 * Determine wallet billing context for the request.
 * No DB or Redis calls — pure logic based on game config and token type.
 * Balance checking is deferred to Redis Lua pre-deduct in chat-core.ts.
 */
export async function validateWallet(
  game: Game | null,
  token: Token
): Promise<WalletValidationResult> {
  // When game is null (Direct API), always developer billing
  const effectiveBillingTo = game
    ? (game.billing_to || "player") as "player" | "developer"
    : "developer" as const

  // For developer billing, use game owner's wallet (or token owner for Direct API)
  // For player billing, use the token owner's wallet
  const walletUserId = effectiveBillingTo === "developer"
    ? (game?.owner_id ?? getTokenOwnerId(token))
    : token.user_uuid

  const isDeveloperContext = effectiveBillingTo === "developer" || walletUserId.startsWith("org_")

  // Determine overdraft limit based on context
  const overdraftLimit = isDeveloperContext
    ? DEFAULT_DEVELOPER_OVERDRAFT_USD
    : PLAYER_MAX_OVERDRAFT_USD

  console.log(
    `[WALLET] Context: billing_to=${effectiveBillingTo}, walletOwnerId=${walletUserId}, overdraft=$${overdraftLimit} (no DB query)`
  )

  return {
    success: true,
    walletUserId,
    effectiveBillingTo,
    isDeveloperContext,
    overdraftLimit,
  }
}

/**
 * Get the wallet owner ID based on billing_to (who pays)
 */
export function getWalletOwnerId(game: Game | null, token: Token): string {
  const billingTo = game
    ? (game.billing_to || "player") as "player" | "developer"
    : "developer" as const
  return billingTo === "developer"
    ? (game?.owner_id ?? getTokenOwnerId(token))
    : token.user_uuid
}
