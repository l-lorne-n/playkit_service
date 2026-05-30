import { type NextRequest, NextResponse } from "next/server"
import { createTitle, getTitlesByOwner, createGameWithTitle } from "@playkit/db"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { moderateText } from "@/lib/moderation"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { isValidChannel } from "@playkit/db"
import type { DistributionChannel } from "@playkit/db"

/**
 * POST /api/titles
 * Create a new title (game product) with its first channel version
 */
export async function POST(request: NextRequest) {
  try {
    // Require developer or higher role
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])

    // Get owner context (organization or personal workspace)
    const { ownerId, userId } = await getOwnerContext()

    const body = await request.json()
    const { name, description, channelType = 'standalone' } = body

    // Validate name
    if (!name || typeof name !== "string" || !name.trim()) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.GAME_NAME_REQUIRED), code: ERROR_CODES.GAME_NAME_REQUIRED },
        { status: 400 }
      )
    }

    // Validate channel type
    if (!isValidChannel(channelType)) {
      return NextResponse.json(
        { error: `Invalid channel type: ${channelType}`, code: "INVALID_CHANNEL_TYPE" },
        { status: 400 }
      )
    }

    // Content moderation
    const textToModerate = description?.trim()
      ? `${name.trim()} ${description.trim()}`
      : name.trim()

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
      await captureApiError(moderationError, "/api/titles", "POST", { operation: "moderation_check" })
    }

    // Create title with first channel version
    const result = await createGameWithTitle(
      name.trim(),
      ownerId,
      userId,
      description?.trim() || null,
      channelType as DistributionChannel
    )

    return NextResponse.json({
      title: result.title,
      game: result.game,
    })
  } catch (error) {
    console.error("[SERVER] Failed to create title:", error)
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
    await captureApiError(error, "/api/titles", "POST")
    return NextResponse.json(
      { error: "Failed to create title", code: "FAILED_TO_CREATE_TITLE" },
      { status: 500 }
    )
  }
}

/**
 * GET /api/titles
 * Get all titles owned by the current organization/user
 */
export async function GET(request: NextRequest) {
  try {
    // Require developer or higher role
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])

    // Get owner context
    const { ownerId } = await getOwnerContext()

    // Fetch titles
    const titles = await getTitlesByOwner(ownerId)

    return NextResponse.json(titles)
  } catch (error) {
    console.error("[SERVER] Failed to fetch titles:", error)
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
    await captureApiError(error, "/api/titles", "GET")
    return NextResponse.json(
      { error: "Failed to fetch titles", code: "FAILED_TO_FETCH_TITLES" },
      { status: 500 }
    )
  }
}
