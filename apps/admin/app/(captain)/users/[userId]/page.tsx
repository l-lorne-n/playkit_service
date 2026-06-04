import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { requirePlatformRole } from "@playkit/auth/server"
import { ROLE_HIERARCHY } from "@playkit/auth"
import { getUserDetail, getUserWallet, getUserGames } from "../_loaders"
import { UserDetailClient } from "../_components/user-detail-client"

export const metadata: Metadata = { title: "用户详情 · Playkit 管理控制台" }

export default async function UserDetailPage({
  params,
}: {
  params: Promise<{ userId: string }>
}) {
  const { userRole } = await requirePlatformRole([
    "administrator",
    "super_admin",
    "creator",
  ])
  const { userId } = await params

  const [user, wallet, games] = await Promise.all([
    getUserDetail(userId),
    getUserWallet(userId),
    getUserGames(userId),
  ])

  if (!user) notFound()

  if (ROLE_HIERARCHY[user.role] >= ROLE_HIERARCHY[userRole]) {
    notFound()
  }

  return (
    <UserDetailClient
      user={user}
      wallet={wallet}
      games={games}
      viewerRole={userRole}
    />
  )
}
