import { SignUp } from "@clerk/nextjs"

export const dynamic = "force-dynamic"

/**
 * Central authenticator sign-up page (authenticator.playkit.ai/sign-up).
 * Mirror of the sign-in page. `routing="path"` keeps the multi-step flow on
 * this domain; localization comes from the ClerkProvider in the root layout.
 */
export default function SignUpPage() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1.5rem",
        background: "linear-gradient(135deg, #f8fafc 0%, #faf5ff 50%, #ffffff 100%)",
      }}
    >
      <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
    </div>
  )
}
