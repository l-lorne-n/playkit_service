import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server"

// Public routes - no auth needed
const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/sso-callback(.*)",
  "/oauth/authorize(.*)",
  "/device(.*)",
  // OAuth API endpoints handle their own auth
  "/api/oauth/(.*)",
  // Legacy compatibility routes for existing SDKs
  "/api/device-auth/(.*)",
  "/api/auth/(.*)",
])

// Internal API routes that require Clerk session
const isProtectedRoute = createRouteMatcher([
  "/api/internal/(.*)",
])

export default clerkMiddleware(async (auth, req) => {
  if (isPublicRoute(req)) {
    return
  }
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
