import { Suspense } from "react"
import { SignInScreen } from "@/components/auth/sign-in-screen"

export const dynamic = "force-dynamic"

/**
 * Central authenticator sign-in page (authenticator.playkit.ai/sign-in).
 *
 * Consumer apps (dashboard, player, …) point `NEXT_PUBLIC_CLERK_SIGN_IN_URL`
 * here, so their middleware redirects unauthenticated users to this page with a
 * `?redirect_url=` back to the original page. Our custom form reads and
 * validates that param (against the playkit.ai trust boundary) before
 * navigating back after a successful sign-in.
 */
export default function SignInPage() {
  return (
    <Suspense>
      <SignInScreen />
    </Suspense>
  )
}
