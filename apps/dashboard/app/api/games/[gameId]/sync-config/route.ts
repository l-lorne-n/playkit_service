import { type NextRequest, NextResponse } from "next/server"
import { syncGameConfig, disableConfigSync } from "@playkit/db"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { gateGameAccess } from "@/app/api/_lib/game-gate"
import { authErrorResponse } from "@/utils/access"

/**
 * POST /api/games/[gameId]/sync-config
 * Sync configuration from another channel version
 *
 * Body: { sourceGameId: string }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId, orgRole } = await getOwnerContext()
    const { gameId } = await params

    const target = await gateGameAccess({
      gameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "game:edit",
      requireModifiable: true,
    })
    if (!target.ok) return target.response

    const body = await request.json()
    const { sourceGameId } = body

    if (!sourceGameId) {
      return NextResponse.json(
        { error: "sourceGameId is required", code: "MISSING_SOURCE_GAME" },
        { status: 400 }
      )
    }

    const source = await gateGameAccess({
      gameId: sourceGameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "game:read",
    })
    if (!source.ok) {
      return NextResponse.json(
        { error: "Source game not found or access denied", code: "SOURCE_GAME_NOT_FOUND" },
        { status: 404 }
      )
    }

    // Sync configuration
    const updatedGame = await syncGameConfig(gameId, sourceGameId)

    return NextResponse.json({ game: updatedGame })
  } catch (error) {
    console.error("[SERVER] Failed to sync config:", error)
    const authResp = authErrorResponse(error)
    if (authResp) return authResp
    if (error instanceof Error) {
      if (error.message.includes("same title")) {
        return NextResponse.json(
          { error: error.message, code: "DIFFERENT_TITLES" },
          { status: 400 }
        )
      }
    }
    await captureApiError(error, "/api/games/[gameId]/sync-config", "POST")
    return NextResponse.json(
      { error: "Failed to sync configuration", code: "FAILED_TO_SYNC_CONFIG" },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/games/[gameId]/sync-config
 * Disable configuration sync for a game
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId, orgRole } = await getOwnerContext()
    const { gameId } = await params

    const target = await gateGameAccess({
      gameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "game:edit",
      requireModifiable: true,
    })
    if (!target.ok) return target.response

    // Disable sync
    const updatedGame = await disableConfigSync(gameId)

    return NextResponse.json({ game: updatedGame })
  } catch (error) {
    console.error("[SERVER] Failed to disable config sync:", error)
    const authResp = authErrorResponse(error)
    if (authResp) return authResp
    await captureApiError(error, "/api/games/[gameId]/sync-config", "DELETE")
    return NextResponse.json(
      { error: "Failed to disable config sync", code: "FAILED_TO_DISABLE_SYNC" },
      { status: 500 }
    )
  }
}
