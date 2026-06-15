import { auth, currentUser } from "@clerk/nextjs/server"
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
      if (!token || !token.id.startsWith('player-')) {
        // playerToken无效，重定向到登录页
        redirect("/sign-in?error=invalid_player_token")
      }
      // playerToken有效，直接使用
    } catch (error) {
      console.error("Player token verification failed:", error)
      redirect("/sign-in?error=invalid_player_token")
    }
  } else {
    // 没有playerToken，需要 Clerk 登录 —— 交给中央认证服务（apps/account）处理
    const user = await currentUser()
    if (!user) {
      const { redirectToSignIn } = await auth()
      return redirectToSignIn()
    }
  }

  return <PlayerPortalDashboard playerToken={playerToken} />
}
