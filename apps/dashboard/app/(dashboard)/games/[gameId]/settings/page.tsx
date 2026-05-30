import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { requireRole } from "@playkit/auth/server"
import { getGameById } from "@playkit/db"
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

  await requireRole([
    "developer",
    "maintainer",
    "administrator",
    "super_admin",
    "creator",
  ])

  const ctx = await getOwnerContext()
  // Scope the lookup to the caller's owner (org or personal) so a game from
  // another workspace can't be read by guessing its id.
  const game = await getGameById(gameId, ctx.ownerId)
  if (!game) notFound()

  return (
    <GameSettingsClient
      game={{
        id: game.id,
        name: game.name,
        description: game.description ?? null,
        createdAt: game.created_at,
      }}
    />
  )
}
