import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getGameById } from "@playkit/db"
import { getGamesByTitle } from "@playkit/db"
import { canRequestDeveloperToken } from "@playkit/db"
import { CHANNEL_INFO, type DistributionChannel } from "@playkit/db"
import { captureApiError } from "@playkit/common/sentry"

const ALLOWED_ORIGINS = [
  'https://docs.playkit.ai',
  // Add development origins if needed
  process.env.NODE_ENV === 'development' ? 'http://localhost:3001' : null,
].filter(Boolean) as string[]

// Security headers helper
function getCorsHeaders(origin: string | null) {
  const isAllowedOrigin = origin && ALLOWED_ORIGINS.includes(origin)

  return {
    'Access-Control-Allow-Origin': isAllowedOrigin ? origin : 'null',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Credentials': 'true',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  }
}

export async function OPTIONS(request: NextRequest) {
  const origin = request.headers.get('origin')
  return NextResponse.json({}, {
    status: 200,
    headers: getCorsHeaders(origin)
  })
}

/**
 * Get all channel versions for a game's title
 *
 * Given a gameId (any channel version), returns all channels under the same title.
 * This allows the frontend to show channel selection after user picks a game.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin')
  const corsHeaders = getCorsHeaders(origin)

  try {
    // Verify origin
    if (!origin || !ALLOWED_ORIGINS.includes(origin)) {
      console.error('[get-game-channels] Unauthorized origin:', origin)
      return NextResponse.json(
        { error: "Unauthorized origin" },
        { status: 403, headers: corsHeaders }
      )
    }

    // Verify user authentication via Clerk
    const { userId, orgId, orgRole } = await auth()
    if (!userId) {
      console.error('[get-game-channels] Unauthorized access - no user')
      return NextResponse.json(
        { error: "Unauthorized - please log in" },
        { status: 401, headers: corsHeaders }
      )
    }

    // Parse request body
    const body = await request.json()
    const { gameId } = body

    if (!gameId) {
      return NextResponse.json(
        { error: "gameId is required" },
        { status: 400, headers: corsHeaders }
      )
    }

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    if (!uuidRegex.test(gameId)) {
      return NextResponse.json(
        { error: "Invalid gameId format" },
        { status: 400, headers: corsHeaders }
      )
    }

    console.log('[get-game-channels] Getting channels for game:', gameId, 'user:', userId)

    // Resolve without owner filtering, authorize via the shared developer-access
    // rule so org/collaboration games work (not just personal ones).
    const game = await getGameById(gameId)
    if (!game || !(await canRequestDeveloperToken(userId, gameId, { ownerId: orgId || userId, orgRole }))) {
      console.error('[get-game-channels] Game not found or access denied')
      return NextResponse.json(
        { error: "Game not found or access denied" },
        { status: 404, headers: corsHeaders }
      )
    }

    // If game has no title_id (legacy game), return just this game as the only channel
    if (!game.title_id) {
      const channelType = (game.channel_type || 'standalone') as DistributionChannel
      const channelInfo = CHANNEL_INFO[channelType] || CHANNEL_INFO['standalone']

      return NextResponse.json(
        {
          success: true,
          channels: [{
            id: game.id,
            name: game.name,
            type: channelType,
            description: game.description,
          }],
        },
        { status: 200, headers: corsHeaders }
      )
    }

    // Get all games (channels) under this title
    const titleGames = await getGamesByTitle(game.title_id)

    // Channels under a title all share the title's owner workspace; the user is
    // already authorized for this title (via the parent game above), so list its
    // usable channels regardless of whether the owner is the user or an org.
    const accessibleChannels = (await Promise.all(
      titleGames.map(async (g) => {
        if (
          g.is_suspended ||
          g.is_hosted ||
          g.deleted_at ||
          g.owner_id !== game.owner_id
        ) {
          return null
        }
        const allowed = await canRequestDeveloperToken(userId, g.id, { ownerId: orgId || userId, orgRole })
        return allowed ? g : null
      })
    )).filter((g): g is NonNullable<typeof g> => g !== null)

    // Map to channel format
    const channels = accessibleChannels.map(g => {
      const channelType = (g.channel_type || 'standalone') as DistributionChannel
      return {
        id: g.id,
        name: g.channel_type || 'standalone',
        type: channelType,
        description: g.description,
      }
    })

    return NextResponse.json(
      {
        success: true,
        title_id: game.title_id,
        title_name: game.name,
        channels,
      },
      { status: 200, headers: corsHeaders }
    )
  } catch (error) {
    console.error('[get-game-channels] Error:', error)
    await captureApiError(error, "/api/docs/get-game-channels", "POST")
    return NextResponse.json(
      { error: "Failed to fetch channels" },
      { status: 500, headers: corsHeaders }
    )
  }
}
