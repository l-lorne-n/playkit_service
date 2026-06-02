import { NextResponse } from "next/server"
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server"

// Routes that require Clerk authentication
const isProtectedRoute = createRouteMatcher([
  "/",
  "/games(.*)",
  "/title(.*)",
  "/api/games(.*)",
  "/api/titles(.*)",
  "/api/developer(.*)",
  "/api/user(.*)",
  "/api/survey(.*)",
  "/api/onboarding(.*)",
  "/payment(.*)",
  "/invitationRegister(.*)",
  // Developer onboarding (player-reachable; auto-promotes to developer)
  "/onboarding(.*)",
  // (dashboard) shell paths
  "/models(.*)",
  "/configure(.*)",
  "/monetize(.*)",
  "/observe(.*)",
  "/dev(.*)",
  "/sdk(.*)",
  "/wallet(.*)",
  "/org(.*)",
  "/settings(.*)",
  "/tokens(.*)",
  // Player portal
  "/welcome(.*)",
])

/**
 * Legacy URL → new `/models/text` redirects.
 *
 * `/ai` and `/marketplace` were the pre-PR2 entry points for AI playground and
 * model browsing. Both got folded into `/models/[capability]` so old bookmarks
 * land somewhere reasonable. Preserves query string (channel/title/model).
 */
function rewriteLegacy(req: Request): NextResponse | null {
  const url = new URL(req.url)
  if (url.pathname === "/ai" || url.pathname.startsWith("/ai/") ||
      url.pathname === "/marketplace" || url.pathname.startsWith("/marketplace/")) {
    const dest = new URL("/models/text", url)
    dest.search = url.search
    return NextResponse.redirect(dest, 308)
  }
  return null
}

export default clerkMiddleware(async (auth, req) => {
  const legacy = rewriteLegacy(req)
  if (legacy) return legacy

  if (isProtectedRoute(req)) {
    await auth.protect()
  }
})

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
}
