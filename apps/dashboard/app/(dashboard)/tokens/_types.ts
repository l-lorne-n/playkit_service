/**
 * Client-side types for the account-level tokens page.
 * Components must not import from `_loaders.ts` or `@playkit/db`.
 */

export type AccountTokenRow = {
  id: string
  name: string | null
  gameId: string | null
  gameName: string | null
  createdAt: string
  lastUsedAt: string | null
  expiresAt: string | null
  availableBalanceUsd: string | null
  channel: string | null
}

export type GameRef = {
  id: string
  name: string
}

export type TokensBundle = {
  tokens: AccountTokenRow[]
  games: GameRef[]
  /** Max account-level (game_id = null) tokens, enforced server-side. */
  accountTokenLimit: number
  accountTokenCount: number
}
