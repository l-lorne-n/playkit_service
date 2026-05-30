import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@/utils/roles"
import { getOwnerContext } from "@/utils/owner"
import { gateGameAccess } from "@/app/api/_lib/game-gate"
import {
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
    const { userId, userRole } = await requirePlatformRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    const { ownerId, orgRole } = await getOwnerContext()
    const { gameId } = await context.params

    const g = await gateGameAccess({
      gameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "game:read",
    })
    if (!g.ok) return g.response

    const config = await ensureGameCurrencyConfig(gameId)

    // For standalone games, force display rate to 1
    const isStandalone = !g.game.channel_type || g.game.channel_type === "standalone"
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
    const { userId, userRole } = await requirePlatformRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])
    const { ownerId, orgRole } = await getOwnerContext()
    const { gameId } = await context.params
    const body = await request.json()

    const g = await gateGameAccess({
      gameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "game:edit",
      requireModifiable: true,
    })
    if (!g.ok) return g.response

    // For standalone games, ignore usd_to_display_rate modifications
    const isStandalone = !g.game.channel_type || g.game.channel_type === "standalone"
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
