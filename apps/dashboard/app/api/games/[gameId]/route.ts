import { type NextRequest, NextResponse } from "next/server"
import {
  createLog,
  deleteGame,
  getGameById,
  getGameMembership,
  updateGame,
} from "@playkit/db"
import { hasScope } from "@playkit/auth/scopes"
import { requirePlatformRole } from "@/utils/roles"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { moderateText } from "@/lib/moderation"
import { captureApiError } from "@playkit/common/sentry"
import { getOwnerContext } from "@/utils/owner"

interface RouteParams {
  params: Promise<{ gameId: string }>
}

// Platform-level staff bypass. Orthogonal to per-tenant scopes — these roles
// belong to PlayKit operators and grant cross-tenant access to every game.
function isPlatformAdmin(userRole: string): boolean {
  return userRole === "administrator" || userRole === "super_admin" || userRole === "creator"
}

function gameNotFoundResponse() {
  return NextResponse.json(
    { error: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND), code: ERROR_CODES.GAME_NOT_FOUND },
    { status: 404 },
  )
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const { userId, userRole } = await requirePlatformRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    const { gameId } = await params
    const { name, description } = await request.json()
    const { ownerId, orgRole } = await getOwnerContext()

    if (!name || typeof name !== "string" || !name.trim()) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.GAME_NAME_REQUIRED), code: ERROR_CODES.GAME_NAME_REQUIRED },
        { status: 400 },
      )
    }

    // Platform-staff bypass fetches the game regardless of owner; everyone
    // else is locked to their own workspace.
    const platformAdmin = isPlatformAdmin(userRole)
    const game = platformAdmin
      ? await getGameById(gameId)
      : await getGameById(gameId, ownerId)
    if (!game) return gameNotFoundResponse()

    if (!platformAdmin) {
      const gameRole = await getGameMembership(gameId, userId)
      if (!hasScope({ userId, orgRole, gameRole }, "game:edit", { gameId })) {
        return gameNotFoundResponse()
      }
      // Non-staff cannot edit suspended/hosted games.
      if (game.is_suspended) {
        return NextResponse.json(
          { error: getErrorMessage(ERROR_CODES.GAME_SUSPENDED), code: ERROR_CODES.GAME_SUSPENDED },
          { status: 403 },
        )
      }
      if (game.is_hosted) {
        return NextResponse.json(
          { error: getErrorMessage(ERROR_CODES.GAME_HOSTED), code: ERROR_CODES.GAME_HOSTED },
          { status: 403 },
        )
      }
    }

    const textToModerate = description?.trim()
      ? `${name.trim()} ${description.trim()}`
      : name.trim()
    try {
      const moderationResult = await moderateText(textToModerate)
      if (moderationResult.results[0]?.flagged) {
        return NextResponse.json(
          { error: "Game name or description contains inappropriate content", code: ERROR_CODES.MODERATION_FLAGGED },
          { status: 400 },
        )
      }
    } catch (moderationError) {
      console.error("[SERVER] Moderation check failed:", moderationError)
    }

    const updatedGame = await updateGame(gameId, {
      name: name.trim(),
      description: description?.trim() || null,
    })

    await createLog({
      userId,
      action: "update_game",
      details: { old_name: game.name, new_name: name.trim() },
      gameId,
    })

    return NextResponse.json(updatedGame)
  } catch (error) {
    console.error("[SERVER] Failed to update game:", error)
    await captureApiError(error, "/api/games/[gameId]", "PUT")
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
        { status: 403 },
      )
    }
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.FAILED_TO_UPDATE_GAME), code: ERROR_CODES.FAILED_TO_UPDATE_GAME },
      { status: 500 },
    )
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { userId, userRole } = await requirePlatformRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    const { gameId } = await params
    const { ownerId, orgRole } = await getOwnerContext()

    const platformAdmin = isPlatformAdmin(userRole)
    const game = platformAdmin
      ? await getGameById(gameId)
      : await getGameById(gameId, ownerId)
    if (!game) return gameNotFoundResponse()

    if (!platformAdmin) {
      const gameRole = await getGameMembership(gameId, userId)
      if (!hasScope({ userId, orgRole, gameRole }, "game:delete", { gameId })) {
        return gameNotFoundResponse()
      }
      if (game.is_suspended) {
        return NextResponse.json(
          { error: getErrorMessage(ERROR_CODES.GAME_SUSPENDED), code: ERROR_CODES.GAME_SUSPENDED },
          { status: 403 },
        )
      }
      if (game.is_hosted) {
        return NextResponse.json(
          { error: getErrorMessage(ERROR_CODES.GAME_HOSTED), code: ERROR_CODES.GAME_HOSTED },
          { status: 403 },
        )
      }
    }

    if (platformAdmin) {
      await deleteGame(gameId, undefined, userId)
    } else {
      await deleteGame(gameId, ownerId, undefined)
    }

    await createLog({
      userId,
      action: "delete_game",
      details: { deleted_by_admin: platformAdmin },
      gameId,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[SERVER] Failed to delete game:", error)
    await captureApiError(error, "/api/games/[gameId]", "DELETE")

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
        { status: 403 },
      )
    }
    if (error instanceof Error && error.message.includes("Cannot delete suspended game")) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.GAME_SUSPENDED), code: ERROR_CODES.GAME_SUSPENDED },
        { status: 403 },
      )
    }
    if (error instanceof Error && error.message.includes("Cannot delete hosted game")) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.GAME_HOSTED), code: ERROR_CODES.GAME_HOSTED },
        { status: 403 },
      )
    }
    if (
      error instanceof Error &&
      (error.message.includes("Game not found or access denied") ||
        error.message.includes("already deleted"))
    ) {
      return gameNotFoundResponse()
    }

    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.FAILED_TO_DELETE_GAME), code: ERROR_CODES.FAILED_TO_DELETE_GAME },
      { status: 500 },
    )
  }
}
