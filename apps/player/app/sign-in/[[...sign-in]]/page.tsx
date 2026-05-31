import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

const FALLBACK = "https://authenticator.playkit.ai/sign-in"

/**
 * The player portal does not host its own auth UI — login/registration is owned
 * by the central authenticator (apps/account). Any direct hit on /sign-in is
 * forwarded there, preserving `?redirect_url=` so the user returns to the player
 * after authenticating. Normal flows reach the authenticator via middleware /
 * `redirectToSignIn()` and never land here.
 */
export default function SignInRedirect({
  searchParams,
}: {
  searchParams: { redirect_url?: string }
}) {
  const base = process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL || FALLBACK
  const url = new URL(base)
  if (searchParams.redirect_url) url.searchParams.set("redirect_url", searchParams.redirect_url)
  redirect(url.toString())
}
