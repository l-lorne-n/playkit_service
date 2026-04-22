import { auth, currentUser } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import type { Metadata } from "next"
import { canAccessDashboard } from "@playkit/auth/server"
import {
  getWallet,
  getTransactions,
  getPlayerGamesWithNames,
  DAILY_GIFT_THRESHOLD,
} from "@playkit/db"
import { PlayerWelcome } from "./_components/player-welcome"

export const metadata: Metadata = {
  title: "Welcome · PlayKit.ai",
  description: "Your PlayKit player home — play, earn, and manage your wallet.",
}

export default async function PlayerWelcomePage() {
  const { userId } = await auth()
  if (!userId) {
    redirect("/sign-in")
  }

  // Developers and above belong on the dashboard, not the player home.
  if (await canAccessDashboard()) {
    redirect("/")
  }

  const user = await currentUser()

  // Fetch wallet, games, and transactions in parallel
  const [wallet, games, transactions] = await Promise.all([
    getWallet(userId).catch(() => null),
    getPlayerGamesWithNames(userId).catch(() => []),
    getTransactions(userId, { limit: 10 }).catch(() => []),
  ])

  const balance = wallet?.balance_usd ?? 0
  const today = new Date().toISOString().split("T")[0]
  const lastRefresh = wallet?.last_daily_refresh?.split("T")[0]
  const dailyGiftAvailable =
    lastRefresh !== today && balance < DAILY_GIFT_THRESHOLD

  return (
    <PlayerWelcome
      user={{
        fullName: user?.fullName ?? null,
        email: user?.emailAddresses[0]?.emailAddress ?? null,
        imageUrl: user?.imageUrl ?? null,
      }}
      balance={balance}
      dailyGiftAvailable={dailyGiftAvailable}
      games={games.map((g) => ({
        gameId: g.game_id,
        gameName: g.game_name,
        nickname: g.nickname,
        lastPlayed: g.last_played,
      }))}
      transactions={transactions.map((tx) => ({
        id: tx.id,
        type: tx.transaction_type,
        amountUsd: tx.amount_usd,
        description: tx.description,
        createdAt: tx.created_at,
      }))}
    />
  )
}
