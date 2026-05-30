import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getGameById, getGameMembership } from "@playkit/db"
import { getOwnerContext } from "@/utils/owner"

/**
 * GET /api/games/{gameId}/my-role
 *
 * Returns the current user's role on the given game (if any) plus a flag for
 * whether they're viewing it via admin override (org:admin but no
 * game_members row).
 *
 * Powers the `<RoleBadge>` in the header so it can render the user's actual
 * authority without doing client-side JOINs.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ gameId: string }> },
) {
  const { gameId } = await params

  try {
    const { userId } = await requirePlatformRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    const ctx = await getOwnerContext()

    const game = await getGameById(gameId)
    if (!game) {
      return NextResponse.json({ error: "Game not found" }, { status: 404 })
    }
    const gameOwner = game.owner_id ?? game.user_id
    if (gameOwner !== ctx.ownerId) {
      // Treat foreign-owned games as 404; do not leak existence.
      return NextResponse.json({ error: "Game not found" }, { status: 404 })
    }

    const role = await getGameMembership(gameId, userId)
    const isAdmin = ctx.orgRole === "org:admin" || ctx.orgRole === null
    const adminOverride = isAdmin && role === null

    return NextResponse.json({ gameRole: role, adminOverride })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal error" },
      { status: 500 },
    )
  }
}
