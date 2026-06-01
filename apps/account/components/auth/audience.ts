/**
 * The authenticator serves two audiences. We infer which from the post-login
 * `redirect_url`: if it points at the developer dashboard, the hero copy speaks
 * to building games ("做 AI 游戏"); otherwise it speaks to playing them
 * ("玩 AI 游戏").
 */
export type Audience = "player" | "developer"

export function audienceFor(redirectUrl?: string | null): Audience {
  if (!redirectUrl) return "player"
  try {
    const url = new URL(redirectUrl, "https://authenticator.playkit.ai")
    const host = url.hostname.toLowerCase()
    // dashboard.playkit.ai (and local/preview variants like dashboard-*.vercel.app)
    if (host === "dashboard.playkit.ai" || host.startsWith("dashboard.") || host.includes("dashboard")) {
      return "developer"
    }
  } catch {
    // fall through
  }
  return "player"
}
