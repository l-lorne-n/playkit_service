import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { clerkClient } from "@clerk/nextjs/server"
import { requireRole } from "@playkit/auth/server"
import { getGameById, getGameMembership } from "@playkit/db"
import {
  canDeleteGameWithRole,
  canEditGameWithRole,
  canTransferGameWithRole,
} from "@/utils/game-roles"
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

  const auth = await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])
  const userId = auth.userId

  const ctx = await getOwnerContext()
  const game = await getGameById(gameId, ctx.ownerId)
  if (!game) notFound()

  const myGameRole = await getGameMembership(gameId, userId)
  const canEdit = canEditGameWithRole(ctx.orgRole, myGameRole)
  const canDelete = canDeleteGameWithRole(ctx.orgRole, myGameRole)
  // Transfer is workspace-level (changes billing/tokens/team scope), so it
  // requires source-side org:admin specifically — game-level 'owner' is not
  // enough. Destination admin is *not* required; the recipient workspace's
  // own admins inherit access via canDeleteGameWithRole's role precedence.
  const canTransfer = canTransferGameWithRole(ctx.orgRole)

  // Destinations: every workspace this user can land in — their personal
  // workspace plus every Clerk organization they're a member of — minus the
  // current owner (can't transfer to yourself).
  const fromOwnerId = game.owner_id ?? game.user_id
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
      }}
      capabilities={{ canEdit, canDelete, canTransfer }}
      transferDestinations={destinations}
    />
  )
}
