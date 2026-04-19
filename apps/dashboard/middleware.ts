import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server"

// Routes that require Clerk authentication
const isProtectedRoute = createRouteMatcher([
  "/",
  "/games(.*)",
  "/title(.*)",
  "/support(.*)",
  "/api/games(.*)",
  "/api/titles(.*)",
  "/api/developer(.*)",
  "/api/support(.*)",
  "/api/user(.*)",
  "/api/survey(.*)",
  "/payment(.*)",
  "/invitationRegister(.*)",
  // (dashboard) shell 路径
  "/ai(.*)",
  "/configure(.*)",
  "/monetize(.*)",
  "/observe(.*)",
  "/sdk(.*)",
  "/wallet(.*)",
  "/org(.*)",
  "/settings(.*)",
  // Player onboarding flow
  "/welcome(.*)",
  "/onboarding(.*)",
])

export default clerkMiddleware(async (auth, req) => {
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
