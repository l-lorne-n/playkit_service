import { Suspense } from "react"
import { SignUpScreen } from "@/components/auth/sign-up-screen"

export const dynamic = "force-dynamic"

/**
 * Central authenticator sign-up page. Mirror of the sign-in page; the custom
 * form handles OTP sign-up and transparently pivots to sign-in when the
 * identifier already exists. Honors `?redirect_url=` after completion.
 */
export default function SignUpPage() {
  return (
    <Suspense>
      <SignUpScreen />
    </Suspense>
  )
}
