import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { requirePlatformRole } from "@playkit/auth/server"
import { hasScope } from "@playkit/auth/scopes"
import { loadMembersBootstrap } from "./_loaders"
import { MembersPageClient } from "./_components/members-page-client"
import { getOwnerContext } from "@/utils/owner"

export const metadata: Metadata = { title: "Game Members · PlayKit" }
export const dynamic = "force-dynamic"

type RouteParams = { gameId: string }

export default async function GameMembersPage({
  params,
}: {
  params: Promise<RouteParams>
}) {
  const { gameId } = await params

  const { userId } = await requirePlatformRole([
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

  const canManage = hasScope(
    { userId, orgRole: ctx.orgRole, gameRole: bootstrap.myRole },
    "members:manage",
    { gameId },
  )

  return (
    <MembersPageClient
      bootstrap={bootstrap}
      currentUserId={userId}
      canManage={canManage}
    />
  )
}
