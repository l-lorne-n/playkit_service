import "server-only"

import {
  createDeveloperTokenWithExpiry,
  getGameById,
} from "@playkit/db"
import { getOwnerContext } from "@/utils/owner"

// Playground tokens carry channel='playground' so a later cleanup cron can
// DELETE FROM tokens WHERE channel='playground' AND created_at < now() - interval '1 day'
// without affecting real developer tokens.
const PLAYGROUND_CHANNEL = "playground"
const PLAYGROUND_SCOPES = ["developer:full"] as const

/**
 * Mint a per-game developer token for the AI Studio playground.
 *
 * Called from the `/ai` page's RSC. The minted opaque `dev-{UUID}` is handed
 * to the client-side `PlayKitSDK` as `developerToken`, so playground calls go
 * through the same code path (same auth, same /ai/{gameId}/v2/* endpoints)
 * developers use in production.
 *
 * Defense in depth: re-verifies the channelId belongs to the active owner.
 * The layout + page already filter scope by ownerId, but a stale URL
 * bookmark could otherwise leak a token for a foreign game.
 */
export async function mintPlaygroundToken(
  gameId: string,
  userId: string,
): Promise<string> {
  const { ownerId } = await getOwnerContext()

  const game = await getGameById(gameId)
  if (!game) {
    throw new Error(`mintPlaygroundToken: game not found: ${gameId}`)
  }
  if (game.owner_id !== ownerId) {
    throw new Error(
      `mintPlaygroundToken: game ${gameId} is not owned by ${ownerId}`,
    )
  }

  const token = await createDeveloperTokenWithExpiry(
    gameId,
    userId,
    PLAYGROUND_CHANNEL,
    PLAYGROUND_SCOPES,
    ownerId,
    undefined, // initialBalanceUsd: use default
    "dashboard-playground", // clientId
  )

  // createDeveloperTokenWithExpiry returns a Token row; the `id` field is the
  // opaque `dev-{UUID}` string that SDK uses as Bearer.
  return token.id
}
