import { type NextRequest, NextResponse } from "next/server"
import { createChannelVersion, getGameMembership, getGamesByTitle, getUsedChannels } from "@playkit/db"
import { hasScope } from "@playkit/auth/scopes"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { gateTitleAccess } from "@/app/api/_lib/title-gate"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { isValidChannel, DISTRIBUTION_CHANNELS } from "@playkit/db"
import type { DistributionChannel } from "@playkit/db"
import { authErrorResponse } from "@/utils/access"

/**
 * GET /api/titles/[titleId]/channels
 * Get all channel versions (games) for a title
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

    // Get games (channel versions)
    const allGames = await getGamesByTitle(titleId)
    const canReadAll = gate.platformAdmin || hasScope({ userId, orgRole }, "game:read")
    const games = canReadAll
      ? allGames
      : (await Promise.all(
          allGames.map(async (game) => {
            const gameRole = await getGameMembership(game.id, userId)
            return hasScope({ userId, orgRole, gameRole }, "game:read", { gameId: game.id })
              ? game
              : null
          }),
        )).filter((game): game is NonNullable<typeof game> => game !== null)

    // Also get used and available channels
    const usedChannels = canReadAll
      ? await getUsedChannels(titleId)
      : games
          .map((game) => game.channel_type)
          .filter((channel): channel is DistributionChannel => Boolean(channel))
    const availableChannels = canReadAll
      ? DISTRIBUTION_CHANNELS.filter(c => !usedChannels.includes(c))
      : []

    return NextResponse.json({
      games,
      usedChannels,
      availableChannels,
    })
  } catch (error) {
    console.error("[SERVER] Failed to fetch channels:", error)
    const authResp = authErrorResponse(error)
    if (authResp) return authResp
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
    const authResp = authErrorResponse(error)
    if (authResp) return authResp
    if (error instanceof Error) {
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
