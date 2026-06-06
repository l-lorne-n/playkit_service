import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server"

// All routes in admin require authentication. (The /api/admin route layer was
// retired in favour of server actions; the captain pages under "/" cover auth.)
const isProtectedRoute = createRouteMatcher([
  "/",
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
