import { redirect } from "next/navigation"
import { auth } from "@clerk/nextjs/server"

export const dynamic = "force-dynamic"

// The authenticator hosts no app of its own. Its root exists only as a landing
// for direct hits and for any "lost redirect" fallback (`safeRedirectUrl`,
// ClerkProvider's signInFallbackRedirectUrl="/", the SSO-callback error path) —
// all of which point at `/`. Without this page those 404. Here `/` becomes the
// single role-routing chokepoint.
const HOMEPAGE_URL = process.env.NEXT_PUBLIC_HOMEPAGE_URL || "https://playkit.ai"

export default async function AccountRootPage() {
  const { userId } = await auth()

  // Signed in → the homepage role hub (same target as resolveSignedInTarget's
  // fallback); it shows role-aware Player/Developer entry points.
  if (userId) {
    redirect(HOMEPAGE_URL)
  }

  // Signed out → stay in the authenticator to actually authenticate.
  redirect("/sign-in")
}
