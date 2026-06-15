import { type NextRequest, NextResponse } from "next/server"
import { auth, clerkClient } from "@clerk/nextjs/server"
import { getDeveloperAccessibleGames, getGamesByOwner } from "@playkit/db"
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
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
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

export async function GET(request: NextRequest) {
  const origin = request.headers.get('origin')
  const corsHeaders = getCorsHeaders(origin)

  try {
    // Verify origin
    if (!origin || !ALLOWED_ORIGINS.includes(origin)) {
      console.error('[get-my-games] Unauthorized origin:', origin)
      return NextResponse.json(
        { error: "Unauthorized origin" },
        { status: 403, headers: corsHeaders }
      )
    }

    // Verify user authentication via Clerk
    const { userId } = await auth()
    if (!userId) {
      console.error('[get-my-games] Unauthorized access - no user')
      return NextResponse.json(
        { error: "Unauthorized - please log in" },
        { status: 401, headers: corsHeaders }
      )
    }

    console.log('[get-my-games] Fetching games for user:', userId)

    // Games the user can develop on across all workspaces — personal-owned
    // plus org / collaboration games (game_members owner/editor). Excludes
    // suspended/hosted/deleted, which can't take a developer key anyway.
    const byId = new Map(
      (await getDeveloperAccessibleGames(userId)).map((game) => [game.id, game]),
    )
    try {
      const clerk = await clerkClient()
      const memberships = await clerk.users.getOrganizationMembershipList({ userId, limit: 200 })
      for (const membership of memberships.data) {
        if (membership.role !== "org:admin") continue
        const orgGames = await getGamesByOwner(membership.organization.id).catch(() => [])
        for (const game of orgGames) {
          if (game.is_suspended || game.is_hosted || game.deleted_at || byId.has(game.id)) {
            continue
          }
          byId.set(game.id, { ...game, game_role: "owner" })
        }
      }
    } catch {
      // Clerk organization names/memberships are only used to enrich the list.
    }
    const games = [...byId.values()]

    // Return minimal game information
    const gamesList = games.map(game => ({
      id: game.id,
      name: game.name,
      description: game.description,
      created_at: game.created_at,
      is_suspended: game.is_suspended,
      is_hosted: game.is_hosted,
    }))

    return NextResponse.json(
      {
        success: true,
        games: gamesList,
        user_id: userId,
      },
      { status: 200, headers: corsHeaders }
    )
  } catch (error) {
    console.error('[get-my-games] Error:', error)
    await captureApiError(error, "/api/docs/get-my-games", "GET")
    return NextResponse.json(
      { error: "Failed to fetch games" },
      { status: 500, headers: corsHeaders }
    )
  }
}
