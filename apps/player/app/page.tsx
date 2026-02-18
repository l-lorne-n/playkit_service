import { currentUser } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { PlayerPortalDashboard } from "@/components/player/player-portal-dashboard"
import { getTokenById } from "@playkit/db"

export default async function PlayerPortalPage({
  searchParams,
}: {
  searchParams: { playerToken?: string }
}) {
  // 如果提供了playerToken，验证其有效性
  // 否则需要Clerk登录
  const playerToken = searchParams.playerToken

  if (playerToken) {
    // 验证playerToken是否有效
    try {
      const token = await getTokenById(playerToken)
      if (!token || token.token_type !== 'player') {
        // playerToken无效，重定向到登录页
        redirect("/sign-in?error=invalid_player_token")
      }
      // playerToken有效，直接使用
    } catch (error) {
      console.error("Player token verification failed:", error)
      redirect("/sign-in?error=invalid_player_token")
    }
  } else {
    // 没有playerToken，需要Clerk登录
    const user = await currentUser()
    if (!user) {
      redirect("/sign-in")
    }
  }

  return <PlayerPortalDashboard playerToken={playerToken} />
}
