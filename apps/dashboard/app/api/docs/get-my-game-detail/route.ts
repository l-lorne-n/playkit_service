import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getGameById } from "@playkit/db"
import { ensureDefaultDeveloperToken } from "@playkit/db"
import { canRequestDeveloperToken } from "@playkit/db"
import { getActiveTemplates } from "@playkit/db"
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

export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin')
  const corsHeaders = getCorsHeaders(origin)

  try {
    // Verify origin
    if (!origin || !ALLOWED_ORIGINS.includes(origin)) {
      console.error('[get-my-game-detail] Unauthorized origin:', origin)
      return NextResponse.json(
        { error: "Unauthorized origin" },
        { status: 403, headers: corsHeaders }
      )
    }

    // Verify user authentication via Clerk
    const { userId, orgId, orgRole } = await auth()
    if (!userId) {
      console.error('[get-my-game-detail] Unauthorized access - no user')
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

    console.log('[get-my-game-detail] Getting details for game:', gameId, 'user:', userId)

    // Resolve the game without owner filtering, then authorize via the shared
    // developer-access rule (personal owner OR game_members owner/editor) so
    // org-owned and collaboration games work, not just personal ones.
    const game = await getGameById(gameId)
    if (!game || !(await canRequestDeveloperToken(userId, gameId, { ownerId: orgId || userId, orgRole }))) {
      console.error('[get-my-game-detail] Game not found or access denied')
      return NextResponse.json(
        { error: "Game not found or access denied" },
        { status: 404, headers: corsHeaders }
      )
    }

    // Check if game is suspended or hosted
    if (game.is_suspended) {
      return NextResponse.json(
        { error: "Game is suspended. Please contact support." },
        { status: 403, headers: corsHeaders }
      )
    }

    if (game.is_hosted) {
      return NextResponse.json(
        { error: "Game is hosted by platform. Developer tokens are not available." },
        { status: 403, headers: corsHeaders }
      )
    }

    // Get the game's Default Dev Key, minting one on demand for games created
    // before auto-provisioning (token owner = the game's workspace).
    const primaryToken = await ensureDefaultDeveloperToken(gameId, userId, game.owner_id)

    // Get all active platform model templates (new architecture: shared across all games)
    const templates = await getActiveTemplates()

    return NextResponse.json(
      {
        success: true,
        token: {
          id: primaryToken.id,
          name: primaryToken.name,
          created_at: primaryToken.created_at,
          last_used_at: primaryToken.last_used_at,
        },
        game: {
          id: game.id,
          name: game.name,
        },
        models: templates.map(template => ({
          id: template.id,
          model_name: template.model_name,
          provider: template.provider,
          type: template.model_type || 'text',
          is_platform_model: true,
          status: 'active',
        })),
      },
      { status: 200, headers: corsHeaders }
    )
  } catch (error) {
    console.error('[get-my-game-detail] Error:', error)
    await captureApiError(error, "/api/docs/get-my-game-detail", "POST")
    return NextResponse.json(
      { error: "Failed to fetch game details" },
      { status: 500, headers: corsHeaders }
    )
  }
}
