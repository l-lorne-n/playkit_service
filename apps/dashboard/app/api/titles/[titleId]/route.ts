import { type NextRequest, NextResponse } from "next/server"
import { deleteTitle, getGameMembership, getTitleWithGames, updateTitle } from "@playkit/db"
import { hasScope } from "@playkit/auth/scopes"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { moderateText } from "@/lib/moderation"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { gateTitleAccess } from "@/app/api/_lib/title-gate"
import { authErrorResponse } from "@/utils/access"

/**
 * GET /api/titles/[titleId]
 * Get a single title with its channel versions (games)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ titleId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId, orgRole } = await getOwnerContext()
    const { titleId } = await params

    const gate = await gateTitleAccess({
      titleId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "game:read",
    })
    if (!gate.ok) return gate.response

    // Get title with games
    const title = await getTitleWithGames(titleId)
    if (!title) {
      return NextResponse.json({ error: "Title not found" }, { status: 404 })
    }
    const titleWithGames = title as unknown as {
      games?: Array<{ id: string } & Record<string, unknown>>
    }
    const canReadAll = gate.platformAdmin || hasScope({ userId, orgRole }, "game:read")
    if (!canReadAll && Array.isArray(titleWithGames.games)) {
      const visibleGames = await Promise.all(
        titleWithGames.games.map(async (game) => {
          const gameRole = await getGameMembership(game.id, userId)
          return hasScope({ userId, orgRole, gameRole }, "game:read", { gameId: game.id })
            ? game
            : null
        }),
      )
      titleWithGames.games = visibleGames.filter((game) => game !== null)
    }

    return NextResponse.json(title)
  } catch (error) {
    console.error("[SERVER] Failed to fetch title:", error)
    const authResp = authErrorResponse(error)
    if (authResp) return authResp
    await captureApiError(error, "/api/titles/[titleId]", "GET")
    return NextResponse.json(
      { error: "Failed to fetch title", code: "FAILED_TO_FETCH_TITLE" },
      { status: 500 }
    )
  }
}

/**
 * PATCH /api/titles/[titleId]
 * Update a title
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ titleId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId, orgRole } = await getOwnerContext()
    const { titleId } = await params

    const gate = await gateTitleAccess({
      titleId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "org:manage",
    })
    if (!gate.ok) return gate.response

    const body = await request.json()
    const {
      name,
      description,
      default_billing_mode,
      default_enable_input_moderation,
      default_input_moderation_strategy,
      default_enable_output_moderation,
      default_output_moderation_strategy,
    } = body

    // Content moderation if name or description changed
    if (name || description) {
      const textToModerate = [name, description].filter(Boolean).join(' ')
      try {
        const moderationResult = await moderateText(textToModerate)
        if (moderationResult.results[0]?.flagged) {
          return NextResponse.json(
            { error: "Title name or description contains inappropriate content", code: ERROR_CODES.MODERATION_FLAGGED },
            { status: 400 }
          )
        }
      } catch (moderationError) {
        console.error("[SERVER] Moderation check failed:", moderationError)
        await captureApiError(moderationError, "/api/titles/[titleId]", "PATCH", { operation: "moderation_check" })
      }
    }

    // Update title
    const updatedTitle = await updateTitle(titleId, {
      name: name?.trim(),
      description: description?.trim(),
      default_billing_mode,
      default_enable_input_moderation,
      default_input_moderation_strategy,
      default_enable_output_moderation,
      default_output_moderation_strategy,
    })

    return NextResponse.json(updatedTitle)
  } catch (error) {
    console.error("[SERVER] Failed to update title:", error)
    const authResp = authErrorResponse(error)
    if (authResp) return authResp
    if (error instanceof Error) {
      if (error.message === "Title not found") {
        return NextResponse.json({ error: "Title not found" }, { status: 404 })
      }
    }
    await captureApiError(error, "/api/titles/[titleId]", "PATCH")
    return NextResponse.json(
      { error: "Failed to update title", code: "FAILED_TO_UPDATE_TITLE" },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/titles/[titleId]
 * Soft delete a title (and optionally its channel versions)
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ titleId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId, orgRole } = await getOwnerContext()
    const { titleId } = await params

    const gate = await gateTitleAccess({
      titleId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "org:manage",
    })
    if (!gate.ok) return gate.response

    // Check if title has games - prevent deletion if it does
    const title = await getTitleWithGames(titleId)
    if (title && title.games && title.games.length > 0) {
      return NextResponse.json(
        { error: "Cannot delete title with existing channel versions. Delete all channels first.", code: "TITLE_HAS_CHANNELS" },
        { status: 400 }
      )
    }

    // Delete title
    await deleteTitle(titleId)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[SERVER] Failed to delete title:", error)
    const authResp = authErrorResponse(error)
    if (authResp) return authResp
    await captureApiError(error, "/api/titles/[titleId]", "DELETE")
    return NextResponse.json(
      { error: "Failed to delete title", code: "FAILED_TO_DELETE_TITLE" },
      { status: 500 }
    )
  }
}
