import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { requireRole } from "@playkit/auth/server"
import { loadMembersBootstrap } from "./_loaders"
import { MembersPageClient } from "./_components/members-page-client"
import { getOwnerContext } from "@/utils/owner"
import { canManageMembersWithRole } from "@/utils/game-roles"

export const metadata: Metadata = { title: "Game Members · PlayKit" }
export const dynamic = "force-dynamic"

type RouteParams = { gameId: string }

export default async function GameMembersPage({
  params,
}: {
  params: Promise<RouteParams>
}) {
  const { gameId } = await params

  const { userId } = await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const ctx = await getOwnerContext()
  const bootstrap = await loadMembersBootstrap({
    gameId,
    userId,
    ownerId: ctx.ownerId,
    orgId: ctx.orgId,
  })

  if (!bootstrap) notFound()

  const canManage = canManageMembersWithRole(ctx.orgRole, bootstrap.myRole)

  return (
    <MembersPageClient
      bootstrap={bootstrap}
      currentUserId={userId}
      canManage={canManage}
    />
  )
}
