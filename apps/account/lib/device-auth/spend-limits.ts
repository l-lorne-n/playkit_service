/**
 * Spend-limit policy for tokens issued through the OAuth / device-auth consent
 * flow. The consent UI requires an explicit max-spend amount (prefilled with
 * the per-token-type default); the consent POST enforces the same bounds.
 * `tokens.available_balance_usd` NULL means unlimited — this flow never issues
 * unlimited tokens.
 */
export const SPEND_DEFAULT_USD = { developer: 10, player: 5 } as const
export const SPEND_MIN_USD = 0.01
export const SPEND_MAX_USD = 1000

export interface SpendPolicy {
  default_usd: number
  min_usd: number
  max_usd: number
}

export function spendPolicyFor(tokenType: 'developer' | 'player'): SpendPolicy {
  return {
    default_usd: SPEND_DEFAULT_USD[tokenType],
    min_usd: SPEND_MIN_USD,
    max_usd: SPEND_MAX_USD,
  }
}

/**
 * Validate a consent-supplied spend limit. Returns the amount rounded to
 * cents, or null if missing / not a finite number / out of bounds.
 */
export function parseSpendLimit(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const rounded = Math.round(value * 100) / 100
  if (rounded < SPEND_MIN_USD || rounded > SPEND_MAX_USD) return null
  return rounded
}
