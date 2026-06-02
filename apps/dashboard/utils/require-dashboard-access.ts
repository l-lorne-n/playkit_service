import { redirect } from "next/navigation"
import { auth } from "@clerk/nextjs/server"
import type { Roles } from "@/types/globals"

const DASHBOARD_ROLES: Roles[] = [
  "developer",
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
]

/**
 * Gate for every `(dashboard)` route.
 *
 * Anyone below `developer` (i.e. a `player`) is sent through `/onboarding`,
 * which auto-promotes them to `developer` on completion — instead of the old
 * `notFound()` that surfaced as a bare 404. Unauthenticated requests go to the
 * central authenticator.
 *
 * Reads the role straight off `sessionClaims` and redirects with Next's
 * `redirect()` (the framework-handled `NEXT_REDIRECT`), so — unlike the raw
 * page-level `requirePlatformRole` calls — it never throws an uncaught
 * "Insufficient permissions" into Sentry.
 *
 * Returns `{ userId, userRole }` so it is a drop-in replacement at call sites
 * that need the id.
 */
export async function requireDashboardAccess(): Promise<{
  userId: string
  userRole: Roles
}> {
  const { userId, sessionClaims } = await auth()

  if (!userId) {
    redirect(
      process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL ??
        "https://authenticator.playkit.ai/sign-in",
    )
  }

  const userRole = sessionClaims?.metadata?.role ?? "player"

  if (!DASHBOARD_ROLES.includes(userRole)) {
    redirect("/onboarding")
  }

  return { userId, userRole }
}
