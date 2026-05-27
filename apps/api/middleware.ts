import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server"
import { NextRequest, NextResponse } from "next/server"
import { PRIMARY_DOMAIN, shouldRedirectDomain } from "@/lib/domain-config"
import { handleCorsOptions } from "@/lib/cors"

// Routes that require Clerk authentication
// Supports both /api/X and /X (flattened) paths
const isProtectedRoute = createRouteMatcher([
  "/dashboard(.*)",
  "/(api/)?games(.*)",
  "/(api/)?user(.*)",
  "/apply-developer",
  "/admin(.*)",
  "/playerPortal"
])

// Routes that are completely public (no authentication needed)
// Supports both /api/X and /X (flattened) paths
const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/sso-callback(.*)", // SSO callback for OAuth (Google, etc.)
  "/invitationRegister(.*)",
  "/oauth/authorize(.*)", // OAuth authorization page
  "/(api/)?oauth(.*)", // OAuth API endpoints
  "/external-auth/authorize(.*)", // External auth popup page (handles own auth)
  "/(api/)?external-auth(.*)", // External auth API endpoints
  "/whatsthis", // PlayKit introduction page
])

// Routes that handle their own authentication (Bearer token or Clerk session)
// Supports both /api/X and /X (flattened) paths
const isCustomAuthRoute = createRouteMatcher([
  "/(api/)?player(.*)", // Player API endpoints have their own auth logic (Bearer token → Clerk fallback)
  "/(api/)?auth/get-player-global-token", // Uses Bearer token with Clerk verification
])

// Clerk middleware handler
const clerkHandler = clerkMiddleware(async (auth, req) => {
  // Routes with custom auth: don't enforce Clerk protection, let route handlers decide
  if (isCustomAuthRoute(req)) {
    return
  }

  // Protected routes: require Clerk authentication
  if (isProtectedRoute(req)) {
    await auth.protect()
  }

  // Public routes: no protection needed
})

// Main middleware: OPTIONS preflight → CORS short-circuit → domain redirect → Clerk
export default async function middleware(req: NextRequest) {
  // CORS preflight bypass — MUST run before clerkMiddleware. Clerk's session
  // resolution rejects cross-origin OPTIONS (no cookies on preflight, by
  // browser spec) as 401, so each route's own OPTIONS export never runs.
  //
  // OPTIONS carries no data and no side effects; returning a permissive
  // CORS response here just tells the browser "you may attempt the real
  // request" — the actual GET/POST that follows still goes through Clerk
  // (or the route's custom auth) for authorisation.
  //
  // allowAll=true mirrors what device-auth/initiate and other public SDK
  // entry points already do at the route level. Internal admin routes that
  // want stricter Origin checking can keep returning a tighter OPTIONS
  // response themselves; this middleware bypass is preflight-only.
  if (req.method === 'OPTIONS') {
    return handleCorsOptions(req, true)
  }

  const host = req.headers.get('host') || ''
  const pathname = req.nextUrl.pathname

  // 遗留域名跳转到主域名（仅前端页面，不影响 API）
  // 必须在 Clerk 之前执行，否则 Clerk 会先尝试 handshake
  if (shouldRedirectDomain(host, pathname)) {
    const url = req.nextUrl.clone()
    url.host = PRIMARY_DOMAIN
    url.port = ''
    url.protocol = 'https:'
    return NextResponse.redirect(url, { status: 301 })
  }

  // 非遗留域名，继续 Clerk 认证流程
  return clerkHandler(req, {} as any)
}

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes (both /api/* and flattened clean paths)
    "/(api|trpc)(.*)",
    "/(auth|device-auth|external|external-auth|games|player|oauth|service|steam)(.*)",
  ],
}
