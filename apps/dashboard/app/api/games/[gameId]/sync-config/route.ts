import { type NextRequest, NextResponse } from "next/server"
import { syncGameConfig, disableConfigSync, getGameById, isGameOwner } from "@playkit/db"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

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
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId } = await getOwnerContext()
    const { gameId } = await params

    // Verify ownership of target game
    const isOwner = await isGameOwner(gameId, ownerId)
    if (!isOwner) {
      return NextResponse.json({ error: "Game not found" }, { status: 404 })
    }

    const body = await request.json()
    const { sourceGameId } = body

    if (!sourceGameId) {
      return NextResponse.json(
        { error: "sourceGameId is required", code: "MISSING_SOURCE_GAME" },
        { status: 400 }
      )
    }

    // Verify ownership of source game
    const isSourceOwner = await isGameOwner(sourceGameId, ownerId)
    if (!isSourceOwner) {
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
    if (error instanceof Error) {
      if (error.message === "Unauthorized") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      }
      if (error.message === "Insufficient permissions") {
        return NextResponse.json(
          { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
          { status: 403 }
        )
      }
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
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId } = await getOwnerContext()
    const { gameId } = await params

    // Verify ownership
    const isOwner = await isGameOwner(gameId, ownerId)
    if (!isOwner) {
      return NextResponse.json({ error: "Game not found" }, { status: 404 })
    }

    // Disable sync
    const updatedGame = await disableConfigSync(gameId)

    return NextResponse.json({ game: updatedGame })
  } catch (error) {
    console.error("[SERVER] Failed to disable config sync:", error)
    if (error instanceof Error) {
      if (error.message === "Unauthorized") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      }
      if (error.message === "Insufficient permissions") {
        return NextResponse.json(
          { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
          { status: 403 }
        )
      }
    }
    await captureApiError(error, "/api/games/[gameId]/sync-config", "DELETE")
    return NextResponse.json(
      { error: "Failed to disable config sync", code: "FAILED_TO_DISABLE_SYNC" },
      { status: 500 }
    )
  }
}
