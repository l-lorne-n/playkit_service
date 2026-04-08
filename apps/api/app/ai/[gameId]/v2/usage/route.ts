/**
 * Game Usage/Cost Query API
 * GET /ai/[gameId]/v2/usage?period=30d
 *
 * Returns aggregated cost and usage data from model_usage table.
 * Requires developer token authentication.
 */

import { NextRequest, NextResponse } from "next/server"
import { authenticateRequest } from "@/lib/ai/middleware/authenticate"
import { getGameUsageStats } from "@playkit/db"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string }> }
) {
  const { gameId } = await params

  const auth = await authenticateRequest(request, gameId)
  if (!auth.success) {
    return auth.response
  }

  // Only developer tokens can query usage
  if (auth.token.token_type !== "developer") {
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "Usage API requires a developer token" } },
      { status: 403 }
    )
  }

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
