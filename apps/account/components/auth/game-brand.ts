import { getGameById } from "@playkit/db/operations/games"

/**
 * Optional game branding context for the central sign-in / sign-up screens.
 *
 * OAuth/device flows hand off to /sign-in with `?game_id=`, so the login page
 * can keep the game context players started from ("<game> 使用 PlayKit 登录").
 * Resolved server-side from the database — the query param only carries an id,
 * never display strings or URLs, so the branding can't be spoofed by crafted
 * links.
 */
export interface GameBrand {
  name: string
  /** Square logo uploaded by the developer (Vercel Blob URL). */
  iconUrl: string | null
  /** Landscape key art for the sign-in hero panel. */
  promoImageUrl: string | null
}

export async function gameBrandFor(gameId?: string | null): Promise<GameBrand | null> {
  if (!gameId || gameId === "global") return null
  try {
    const game = await getGameById(gameId)
    if (!game) return null
    return {
      name: game.name,
      iconUrl: game.icon_url ?? null,
      promoImageUrl: game.promo_image_url ?? null,
    }
  } catch {
    // Branding is cosmetic — never block sign-in on a lookup failure.
    return null
  }
}
