import "server-only"

import {
  getDeveloperTokensByOwner,
  getTitlesWithGamesByOwner,
} from "@playkit/db"
import { requireScope } from "@playkit/auth/scopes"
import { getOwnerContext } from "@/utils/owner"
import type { AccountTokenRow, GameRef, TokensBundle } from "./_types"

const ACCOUNT_TOKEN_LIMIT = 10 // mirrors /api/tokens POST gate

export async function loadTokensBundle(): Promise<TokensBundle> {
  const { ownerId, userId, orgRole } = await getOwnerContext()
  const denial = requireScope({ userId, orgRole }, "token:read")
  if (denial) {
    return {
      tokens: [],
      games: [],
      accountTokenLimit: ACCOUNT_TOKEN_LIMIT,
      accountTokenCount: 0,
    }
  }

  const [tokens, titles] = await Promise.all([
    getDeveloperTokensByOwner(ownerId).catch((err) => {
      console.error("[tokens] failed to load tokens", err)
      return []
    }),
    getTitlesWithGamesByOwner(ownerId).catch((err) => {
      console.error("[tokens] failed to load titles", err)
      return []
    }),
  ])

  const games: GameRef[] = []
  for (const t of titles) {
    for (const g of t.games ?? []) {
      games.push({ id: g.id, name: g.name })
    }
  }
  const gameById = new Map(games.map((g) => [g.id, g.name]))

  const rows: AccountTokenRow[] = tokens.map((t) => ({
    id: t.id,
    name: t.name,
    gameId: t.game_id,
    gameName: t.game_id ? (gameById.get(t.game_id) ?? null) : null,
    createdAt: t.created_at,
    lastUsedAt: t.last_used_at,
    expiresAt: t.expires_at,
    availableBalanceUsd: t.available_balance_usd,
    channel: t.channel ?? null,
  }))

  const accountTokenCount = rows.filter((r) => r.gameId === null).length

  return {
    tokens: rows,
    games,
    accountTokenLimit: ACCOUNT_TOKEN_LIMIT,
    accountTokenCount,
  }
}
