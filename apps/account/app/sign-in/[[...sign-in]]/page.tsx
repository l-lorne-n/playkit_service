import { SignIn } from "@clerk/nextjs"

export const dynamic = "force-dynamic"

/**
 * Central authenticator sign-in page (authenticator.playkit.ai/sign-in).
 *
 * Consumer apps (dashboard, etc.) point `NEXT_PUBLIC_CLERK_SIGN_IN_URL` here, so
 * their middleware redirects unauthenticated users to this page with a
 * `?redirect_url=` back to the original page. `routing="path"` keeps Clerk's
 * multi-step flow on this domain; localization comes from the ClerkProvider in
 * the root layout. We deliberately do NOT set forceRedirectUrl so the
 * `redirect_url` query param wins and the user returns to where they came from.
 */
export default function SignInPage() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1.5rem",
        background: "linear-gradient(135deg, #f8fafc 0%, #eff6ff 50%, #ffffff 100%)",
      }}
    >
      <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" />
    </div>
  )
}
