import { Suspense } from "react"
import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { SignUpScreen } from "@/components/auth/sign-up-screen"
import { resolveSignedInTarget } from "@/components/auth/redirect"
import { audienceFor } from "@/components/auth/audience"
import { randomHeroArt } from "@/components/auth/hero-art"
import { gameBrandFor } from "@/components/auth/game-brand"

export const dynamic = "force-dynamic"

/**
 * Central authenticator sign-up page. Mirror of the sign-in page; the custom
 * form handles OTP sign-up and transparently pivots to sign-in when the
 * identifier already exists. Honors `?redirect_url=` after completion.
 */
export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect_url?: string; game_id?: string }>
}) {
  const { userId } = await auth()
  const { redirect_url, game_id } = await searchParams
  if (userId) redirect(resolveSignedInTarget(redirect_url))
  const game = await gameBrandFor(game_id)

  return (
    <Suspense>
      <SignUpScreen audience={audienceFor(redirect_url)} artSrc={randomHeroArt()} game={game} />
    </Suspense>
  )
}
