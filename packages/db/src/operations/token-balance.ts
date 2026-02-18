/**
 * Token Balance Operations
 *
 * Manages the available_balance_usd field on Developer Tokens.
 * This field acts as a spending quota - consumption deducts from both
 * the organization wallet AND this token balance.
 *
 * Key concepts:
 * - available_balance_usd = NULL means unlimited (only limited by org wallet)
 * - available_balance_usd = 10.0 means max $10 spending quota
 * - Consumption: deducts from org wallet AND token balance
 * - Sandbox recharge: only adds to token balance (not org wallet)
 */

import { db } from "../drizzle"
import { tokens } from "../schema/schema"
import { eq, sql } from "drizzle-orm"
import { toNumericString, NUMERIC_PRECISION } from "../schema/custom-types"

/** Maximum allowed balance for tokens (NUMERIC 16,8 allows up to 99,999,999.99999999) */
const MAX_TOKEN_BALANCE_USD = 99_999_999

/**
 * Validate and format token balance to prevent numeric overflow
 * @param balance - The balance value to validate
 * @returns Formatted balance string safe for database storage
 * @throws Error if balance exceeds maximum allowed value
 */
function validateAndFormatBalance(balance: number): string {
  if (balance < 0) {
    throw new Error(`Invalid token balance: ${balance}. Balance cannot be negative.`)
  }
  if (balance > MAX_TOKEN_BALANCE_USD) {
    throw new Error(`Invalid token balance: ${balance}. Maximum allowed balance is $${MAX_TOKEN_BALANCE_USD.toLocaleString()}.`)
  }
  return toNumericString(balance, NUMERIC_PRECISION.CURRENCY)
}

/**
 * Get the effective balance for a token
 *
 * @param tokenId - Token ID
 * @returns The available balance in USD, or null if unlimited
 */
export async function getTokenBalance(tokenId: string): Promise<number | null> {
  const result = await db
    .select({ available_balance_usd: tokens.available_balance_usd })
    .from(tokens)
    .where(eq(tokens.id, tokenId))
    .limit(1)

  if (!result[0]) {
    throw new Error(`Token not found: ${tokenId}`)
  }

  const balance = result[0].available_balance_usd
  return balance ? parseFloat(balance) : null
}

/**
 * Check if a token has sufficient balance for a charge
 *
 * @param tokenId - Token ID
 * @param amount - Amount to charge in USD
 * @returns True if sufficient balance (or unlimited), false otherwise
 */
export async function hasTokenBalance(tokenId: string, amount: number): Promise<boolean> {
  const balance = await getTokenBalance(tokenId)

  // NULL means unlimited
  if (balance === null) {
    return true
  }

  return balance >= amount
}

/**
 * Charge (deduct from) a token's available balance
 * Used when a Developer Token consumes API resources.
 *
 * @param tokenId - Token ID
 * @param amount - Amount to deduct in USD
 * @throws Error if insufficient balance
 */
export async function chargeTokenBalance(tokenId: string, amount: number): Promise<void> {
  if (amount <= 0) {
    return // Nothing to charge
  }

  // Check current balance first
  const currentBalance = await getTokenBalance(tokenId)

  // NULL means unlimited - nothing to deduct
  if (currentBalance === null) {
    console.log(`[TOKEN-BALANCE] Token ${tokenId} has unlimited balance, skipping deduction`)
    return
  }

  if (currentBalance < amount) {
    throw new Error(
      `Insufficient token balance: required $${amount.toFixed(8)}, available $${currentBalance.toFixed(8)}`
    )
  }

  // Deduct the amount (format to prevent floating point issues)
  await db
    .update(tokens)
    .set({
      available_balance_usd: sql`${tokens.available_balance_usd} - ${toNumericString(amount, NUMERIC_PRECISION.CURRENCY)}`,
    })
    .where(eq(tokens.id, tokenId))

  console.log(
    `[TOKEN-BALANCE] Charged $${amount.toFixed(8)} from token ${tokenId}, ` +
    `new balance: $${(currentBalance - amount).toFixed(8)}`
  )
}

/**
 * Recharge (add to) a token's available balance
 * Used for sandbox mode recharges where we only add to token balance.
 *
 * @param tokenId - Token ID
 * @param amount - Amount to add in USD
 */
export async function rechargeTokenBalance(tokenId: string, amount: number): Promise<void> {
  if (amount <= 0) {
    return // Nothing to add
  }

  // Get current balance
  const currentBalance = await getTokenBalance(tokenId)

  // If currently NULL (unlimited), set to the amount
  // If has a value, add to it
  if (currentBalance === null) {
    await db
      .update(tokens)
      .set({
        available_balance_usd: validateAndFormatBalance(amount),
      })
      .where(eq(tokens.id, tokenId))

    console.log(
      `[TOKEN-BALANCE] Set token ${tokenId} balance to $${amount.toFixed(8)} (was unlimited)`
    )
  } else {
    const newBalance = currentBalance + amount

    await db
      .update(tokens)
      .set({
        available_balance_usd: validateAndFormatBalance(newBalance),
      })
      .where(eq(tokens.id, tokenId))

    console.log(
      `[TOKEN-BALANCE] Recharged $${amount.toFixed(8)} to token ${tokenId}, ` +
      `new balance: $${newBalance.toFixed(8)}`
    )
  }
}

/**
 * Set a token's available balance to a specific value
 * Used for manual balance adjustments by admins/users.
 *
 * @param tokenId - Token ID
 * @param balance - New balance in USD, or null for unlimited
 * @throws Error if balance exceeds maximum allowed value
 */
export async function setTokenBalance(tokenId: string, balance: number | null): Promise<void> {
  await db
    .update(tokens)
    .set({
      available_balance_usd: balance !== null ? validateAndFormatBalance(balance) : null,
    })
    .where(eq(tokens.id, tokenId))

  if (balance === null) {
    console.log(`[TOKEN-BALANCE] Set token ${tokenId} to unlimited balance`)
  } else {
    console.log(`[TOKEN-BALANCE] Set token ${tokenId} balance to $${balance.toFixed(8)}`)
  }
}

/**
 * Initialize a new developer token with default balance
 * Called when creating a new developer token.
 *
 * @param tokenId - Token ID
 * @param defaultBalance - Default balance in USD (typically $10)
 * @throws Error if balance exceeds maximum allowed value
 */
export async function initializeTokenBalance(tokenId: string, defaultBalance: number = 10.0): Promise<void> {
  await db
    .update(tokens)
    .set({
      available_balance_usd: validateAndFormatBalance(defaultBalance),
    })
    .where(eq(tokens.id, tokenId))

  console.log(`[TOKEN-BALANCE] Initialized token ${tokenId} with $${defaultBalance.toFixed(2)} balance`)
}
