import { type NextRequest, NextResponse } from "next/server"
import { getGamesByTitle, createChannelVersion, isTitleOwner, getUsedChannels } from "@playkit/db"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { isValidChannel, DISTRIBUTION_CHANNELS } from "@playkit/db"
import type { DistributionChannel } from "@playkit/db"

/**
 * GET /api/titles/[titleId]/channels
 * Get all channel versions (games) for a title
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ titleId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId } = await getOwnerContext()
    const { titleId } = await params

    // Verify ownership
    const isOwner = await isTitleOwner(titleId, ownerId)
    if (!isOwner) {
      return NextResponse.json({ error: "Title not found" }, { status: 404 })
    }

    // Get games (channel versions)
    const games = await getGamesByTitle(titleId)

    // Also get used and available channels
    const usedChannels = await getUsedChannels(titleId)
    const availableChannels = DISTRIBUTION_CHANNELS.filter(c => !usedChannels.includes(c))

    return NextResponse.json({
      games,
      usedChannels,
      availableChannels,
    })
  } catch (error) {
    console.error("[SERVER] Failed to fetch channels:", error)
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
    await captureApiError(error, "/api/titles/[titleId]/channels", "GET")
    return NextResponse.json(
      { error: "Failed to fetch channels", code: "FAILED_TO_FETCH_CHANNELS" },
      { status: 500 }
    )
  }
}

/**
 * POST /api/titles/[titleId]/channels
 * Create a new channel version for a title
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ titleId: string }> }
) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId, userId } = await getOwnerContext()
    const { titleId } = await params

    const body = await request.json()
    const { channelType, syncFromGameId } = body

    // Validate channel type
    if (!channelType || !isValidChannel(channelType)) {
      return NextResponse.json(
        { error: `Invalid channel type. Must be one of: ${DISTRIBUTION_CHANNELS.join(', ')}`, code: "INVALID_CHANNEL_TYPE" },
        { status: 400 }
      )
    }

    // Create channel version
    const game = await createChannelVersion(
      titleId,
      channelType as DistributionChannel,
      ownerId,
      userId,
      { syncFromGameId }
    )

    return NextResponse.json({ game })
  } catch (error) {
    console.error("[SERVER] Failed to create channel:", error)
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
      if (error.message === "Title not found") {
        return NextResponse.json({ error: "Title not found" }, { status: 404 })
      }
      if (error.message.includes("Access denied")) {
        return NextResponse.json({ error: error.message }, { status: 403 })
      }
      if (error.message.includes("already exists")) {
        return NextResponse.json({ error: error.message, code: "CHANNEL_EXISTS" }, { status: 409 })
      }
    }
    await captureApiError(error, "/api/titles/[titleId]/channels", "POST")
    return NextResponse.json(
      { error: "Failed to create channel", code: "FAILED_TO_CREATE_CHANNEL" },
      { status: 500 }
    )
  }
}
