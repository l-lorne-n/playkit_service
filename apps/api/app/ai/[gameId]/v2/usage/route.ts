/**
 * Game Usage/Cost Query API
 * GET /ai/[gameId]/v2/usage?period=30d
 *
 * Returns aggregated cost and usage data from model_usage table.
 * Requires a key with `usage:read` whose owner owns/collaborates on the game.
 */

import { NextRequest, NextResponse } from "next/server"
import { authenticateRequest } from "@/lib/ai/middleware/authenticate"
import { getGameUsageStats, canRequestDeveloperToken } from "@playkit/db"
import { tokenAllows, SCOPES } from "@playkit/auth/scopes"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const { gameId } = await params

  const auth = await authenticateRequest(request, gameId)
  if (!auth.success) {
    return auth.response
  }

  // Capability + ownership. A global key authenticates against ANY game, so the
  // scope alone is not enough — the key's owner must own/collaborate on THIS
  // game (closes the cross-game cost/usage read).
  const forbidden = NextResponse.json(
    {
      error: {
        code: "FORBIDDEN",
        message: "Usage API requires a key with usage:read for a game you own",
      },
    },
    { status: 403 }
  )
  if (!tokenAllows(auth.token, SCOPES.USAGE_READ)) return forbidden
  const ownsGame =
    auth.token.game_id === gameId ||
    (await canRequestDeveloperToken(auth.token.user_uuid, gameId))
  if (!ownsGame) return forbidden

  const periodParam = request.nextUrl.searchParams.get("period") || "30d"
  const days = parsePeriod(periodParam)

  const stats = await getGameUsageStats(gameId, days)

  return NextResponse.json(stats)
}

function parsePeriod(period: string): number {
  const match = period.match(/^(\d+)d$/)
  if (match) return Math.min(parseInt(match[1], 10), 365)
  return 30
}
