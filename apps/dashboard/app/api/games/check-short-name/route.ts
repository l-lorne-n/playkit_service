import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { validateGameShortName, checkGameShortNameAvailability } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

/**
 * POST /api/games/check-short-name
 * Check if a game short name is valid and available (for creating new games)
 *
 * Request body: { short_name: string }
 * Response: {
 *   valid: boolean,
 *   available: boolean,
 *   error?: string,
 *   conflictingGame?: { id: string, name: string }
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.UNAUTHORIZED), code: ERROR_CODES.UNAUTHORIZED },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { short_name } = body

    if (!short_name) {
      return NextResponse.json({
        valid: false,
        available: false,
        error: "Short name is required"
      })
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

    // Check availability
    const availability = await checkGameShortNameAvailability(short_name)

    return NextResponse.json({
      valid: true,
      available: availability.available,
      conflictingGame: availability.conflictingGame,
      error: availability.available ? undefined : `此名称已被 "${availability.conflictingGame?.name}" 使用`
    })

  } catch (error) {
    console.error("Error checking game short name:", error)
    await captureApiError(error, "/api/games/check-short-name", "POST")
    return NextResponse.json(
      { error: "Failed to check short name availability" },
      { status: 500 }
    )
  }
}
