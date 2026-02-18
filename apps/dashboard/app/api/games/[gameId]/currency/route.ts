import { NextRequest, NextResponse } from "next/server"
import { auth } from "@clerk/nextjs/server"
import { getOwnerContext } from "@/utils/owner"
import { requireGameOwnership } from "@/utils/game-permissions"
import {
  getGameCurrencyConfig,
  ensureGameCurrencyConfig,
  updateGameCurrencyConfig,
  STANDALONE_DISPLAY_RATE,
} from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

/**
 * GET /api/games/[gameId]/currency
 * Get the currency configuration for a game
 */
export async function GET(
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

    const { ownerId } = await getOwnerContext()
    const { gameId } = await context.params

    // Verify ownership
    const { result, game } = await requireGameOwnership(gameId, ownerId)
    if (!result.allowed) {
      return NextResponse.json(
        { error: result.errorMessage, code: result.errorCode },
        { status: result.statusCode || 404 }
      )
    }

    // Get or create currency config
    const config = await ensureGameCurrencyConfig(gameId)

    // For standalone games, force display rate to 1
    const isStandalone = !game?.channel_type || game.channel_type === 'standalone'
    if (isStandalone) {
      config.usd_to_display_rate = STANDALONE_DISPLAY_RATE
    }

    return NextResponse.json({ config })
  } catch (error) {
    console.error("Error fetching currency config:", error)
    await captureApiError(error, "/api/games/[gameId]/currency", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

/**
 * PATCH /api/games/[gameId]/currency
 * Update the currency configuration for a game
 */
export async function PATCH(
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

    const { ownerId } = await getOwnerContext()
    const { gameId } = await context.params
    const body = await request.json()

    // Verify ownership
    const { result, game } = await requireGameOwnership(gameId, ownerId)
    if (!result.allowed) {
      return NextResponse.json(
        { error: result.errorMessage, code: result.errorCode },
        { status: result.statusCode || 404 }
      )
    }

    // Check if game is modifiable
    if (game?.is_suspended) {
      return NextResponse.json(
        { error: "Game is suspended. Cannot update settings.", code: ERROR_CODES.GAME_SUSPENDED },
        { status: 403 }
      )
    }

    if (game?.is_hosted) {
      return NextResponse.json(
        { error: "Game is hosted by the platform. Cannot update settings.", code: ERROR_CODES.GAME_HOSTED },
        { status: 403 }
      )
    }

    // For standalone games, ignore usd_to_display_rate modifications
    const isStandalone = !game?.channel_type || game.channel_type === 'standalone'
    if (isStandalone) {
      delete body.usd_to_display_rate
    }

    const {
      usd_to_display_rate,
      // 赠金配置
      welcome_bonus_enabled,
      welcome_bonus_usd,
      daily_bonus_enabled,
      daily_bonus_usd
    } = body

    // Validate inputs
    // Note: recharge_rate is now per-product in iap_products table
    if (usd_to_display_rate !== undefined) {
      if (typeof usd_to_display_rate !== 'number' || usd_to_display_rate <= 0) {
        return NextResponse.json(
          { error: "usd_to_display_rate must be a positive number" },
          { status: 400 }
        )
      }
    }

    // Validate bonus configurations
    if (welcome_bonus_usd !== undefined) {
      if (typeof welcome_bonus_usd !== 'number' || welcome_bonus_usd < 0) {
        return NextResponse.json(
          { error: "welcome_bonus_usd must be a non-negative number" },
          { status: 400 }
        )
      }
    }

    if (daily_bonus_usd !== undefined) {
      if (typeof daily_bonus_usd !== 'number' || daily_bonus_usd < 0) {
        return NextResponse.json(
          { error: "daily_bonus_usd must be a non-negative number" },
          { status: 400 }
        )
      }
    }

    // Update config
    const config = await updateGameCurrencyConfig(gameId, {
      usd_to_display_rate,
      // 赠金配置
      welcome_bonus_enabled,
      welcome_bonus_usd,
      daily_bonus_enabled,
      daily_bonus_usd
    })

    return NextResponse.json({ config })
  } catch (error: any) {
    console.error("Error updating currency config:", error)
    await captureApiError(error, "/api/games/[gameId]/currency", "PATCH")

    // Return validation errors with 400
    if (error.message?.includes('must be')) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
