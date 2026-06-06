import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { validateGameShortName, checkGameShortNameAvailability, getGameById } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

/**
 * POST /api/games/[gameId]/check-short-name
 * Check if a game short name is valid and available
 *
 * Request body: { short_name: string }
 * Response: {
 *   valid: boolean,
 *   available: boolean,
 *   error?: string,
 *   conflictingGame?: { id: string, name: string }
 * }
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ gameId: string }> }
) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED },
        { status: 401 }
      )
    }

    const { gameId } = await context.params
    const body = await request.json()
    const { short_name } = body

    if (!short_name) {
      return NextResponse.json({
        valid: false,
        available: false,
        error: "Short name is required"
      })
    }

    // First verify the user owns the game
    const game = await getGameById(gameId)
    if (!game || game.owner_id !== userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND), code: ERROR_CODES.GAME_NOT_FOUND },
        { status: 404 }
      )
    }

    // Validate format
    const validation = validateGameShortName(short_name)
    if (!validation.valid) {
      return NextResponse.json({
        valid: false,
        available: false,
        error: validation.error
      })
    }

    // Check availability (exclude current game)
    const availability = await checkGameShortNameAvailability(short_name, gameId)

    return NextResponse.json({
      valid: true,
      available: availability.available,
      conflictingGame: availability.conflictingGame,
      error: availability.available ? undefined : `This short name is already used by "${availability.conflictingGame?.name}"`
    })

  } catch (error) {
    console.error("Error checking game short name:", error)
    await captureApiError(error, "/api/games/[gameId]/check-short-name", "POST")
    return NextResponse.json(
      { error: "Failed to check short name availability" },
      { status: 500 }
    )
  }
}
