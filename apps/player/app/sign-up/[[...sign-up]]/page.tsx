import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

const FALLBACK = "https://authenticator.playkit.ai/sign-up"

/**
 * Registration is owned by the central authenticator (apps/account). Any direct
 * hit on /sign-up is forwarded there, preserving `?redirect_url=`.
 */
export default function SignUpRedirect({
  searchParams,
}: {
  searchParams: { redirect_url?: string }
}) {
  const base = process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL || FALLBACK
  const url = new URL(base)
  if (searchParams.redirect_url) url.searchParams.set("redirect_url", searchParams.redirect_url)
  redirect(url.toString())
}
