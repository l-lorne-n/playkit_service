import { redirect } from "next/navigation"
import { auth } from "@clerk/nextjs/server"
import { createDeveloperAccount } from "@playkit/db"
import type { Roles } from "@/types/globals"

/**
 * Gate for every `(dashboard)` route.
 *
 * Any authenticated user may enter the dashboard — there is no developer/player
 * role wall (anyone can build a game). Unauthenticated requests go to the
 * central authenticator. Higher-tier surfaces (admin app, `canAccessLogs`,
 * `requirePlatformRole`) still gate on the role elsewhere; this gate only
 * requires a signed-in user, so it never throws an uncaught "Insufficient
 * permissions" into Sentry.
 *
 * Returns `{ userId, userRole }` so it stays a drop-in replacement at call
 * sites that need the id or branch on tier.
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

  // Baseline users (player / no role) get their unified wallet provisioned by
  // this best-effort, fire-and-forget upsert. Since the role is never promoted,
  // it runs on dashboard requests for baseline users (not just the first) —
  // idempotent (ensureWallet is SELECT-then-INSERT-on-conflict) and never
  // blocks render; a not-yet-created wallet is handled gracefully downstream
  // (getWallet → null → 0). TODO(perf): provision at the Clerk user.created
  // webhook for all users to drop this from the hot path.
  if (userRole === "player") {
    void createDeveloperAccount(userId).catch(() => {})
  }

  return { userId, userRole }
}
