import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { clerkClient } from "@clerk/nextjs/server"
import { requireDashboardAccess } from "@/utils/require-dashboard-access"
import { hasScope } from "@playkit/auth/scopes"
import { getGameById, getGameMembership } from "@playkit/db"
import { getOwnerContext } from "@/utils/owner"
import { GameSettingsClient } from "./_components/game-settings-client"

export const metadata: Metadata = { title: "Game Settings · PlayKit" }
export const dynamic = "force-dynamic"

type RouteParams = { gameId: string }

export default async function GameSettingsPage({
  params,
}: {
  params: Promise<RouteParams>
}) {
  const { gameId } = await params

  const auth = await requireDashboardAccess()
  const userId = auth.userId

  const ctx = await getOwnerContext()
  const game = await getGameById(gameId, ctx.ownerId)
  if (!game) notFound()

  const myGameRole = await getGameMembership(gameId, userId)
  const authCtx = { userId, orgRole: ctx.orgRole, gameRole: myGameRole }
  const canEdit = hasScope(authCtx, "game:edit", { gameId })
  const canDelete = hasScope(authCtx, "game:delete", { gameId })
  // Workspace-level scope — only granted to org admins / personal workspace
  // owners through ROLE_SCOPES.admin. A per-game 'owner' role does not grant
  // game:transfer (see packages/auth/src/scopes.ts).
  const canTransfer = hasScope(authCtx, "game:transfer", { gameId })

  // Destinations: every workspace this user can land in — their personal
  // workspace plus every Clerk organization they're a member of — minus the
  // current owner (can't transfer to yourself).
  const fromOwnerId = game.owner_id
  let destinations: Array<{ id: string; name: string; kind: "personal" | "org" }> =
    []
  if (canTransfer) {
    const personal = { id: userId, name: "Personal workspace", kind: "personal" as const }
    let orgs: Array<{ id: string; name: string; kind: "org" }> = []
    try {
      const clerk = await clerkClient()
      const memberships = await clerk.users.getOrganizationMembershipList({
        userId,
        limit: 200,
      })
      orgs = memberships.data.map((m) => ({
        id: m.organization.id,
        name: m.organization.name,
        kind: "org" as const,
      }))
    } catch {
      orgs = []
    }
    destinations = [personal, ...orgs].filter((d) => d.id !== fromOwnerId)
  }

  return (
    <GameSettingsClient
      game={{
        id: game.id,
        name: game.name,
        description: game.description ?? null,
        createdAt: game.created_at,
        iconUrl: game.icon_url ?? null,
        promoImageUrl: game.promo_image_url ?? null,
      }}
      capabilities={{ canEdit, canDelete, canTransfer }}
      transferDestinations={destinations}
    />
  )
}
