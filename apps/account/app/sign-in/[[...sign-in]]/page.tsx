import { Suspense } from "react"
import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { SignInScreen } from "@/components/auth/sign-in-screen"
import { resolveSignedInTarget } from "@/components/auth/redirect"
import { audienceFor } from "@/components/auth/audience"
import { randomHeroArt } from "@/components/auth/hero-art"
import { gameBrandFor } from "@/components/auth/game-brand"

export const dynamic = "force-dynamic"

/**
 * Central authenticator sign-in page (authenticator.playkit.ai/sign-in).
 *
 * Consumer apps (dashboard, player, …) point `NEXT_PUBLIC_CLERK_SIGN_IN_URL`
 * here, so their middleware redirects unauthenticated users to this page with a
 * `?redirect_url=` back to the original page.
 *
 * Already signed in → redirect away (validated target, else playkit.ai) so the
 * form never throws `session_exists`. The hero audience (player vs developer)
 * and the random key-art are resolved on the server and passed down so the
 * client render matches.
 */
export default async function SignInPage({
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
      <SignInScreen audience={audienceFor(redirect_url)} artSrc={randomHeroArt()} game={game} />
    </Suspense>
  )
}
