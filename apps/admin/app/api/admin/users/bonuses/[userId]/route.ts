/**
 * GET /api/admin/users/bonuses/[userId]
 *
 * 获取用户的所有游戏赠金记录
 * 用于管理员查看用户在各个游戏中获得的赠金情况
 */

import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getAllPlayerGameBonuses } from "@playkit/db"
import { getGameById } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    await requirePlatformRole(["maintainer", "administrator", "super_admin", "creator"])

    const { userId } = await params

    if (!userId) {
      return NextResponse.json(
        { error: "用户ID是必需的", code: ERROR_CODES.USER_ID_REQUIRED },
        { status: 400 }
      )
    }

    // 获取用户的所有游戏赠金记录
    const bonuses = await getAllPlayerGameBonuses(userId)

    // 添加游戏名称
    const bonusesWithGameNames = await Promise.all(
      bonuses.map(async (bonus) => {
        const game = await getGameById(bonus.game_id)
        return {
          id: bonus.id,
          gameId: bonus.game_id,
          gameName: game?.name || "Unknown Game",
          walletType: bonus.wallet_type,
          // 首次登录赠金
          welcomeBonus: bonus.welcome_bonus_granted_at
            ? {
                grantedAt: bonus.welcome_bonus_granted_at,
                amountUsd: bonus.welcome_bonus_usd,
              }
            : null,
          // 每日登录赠金
          dailyBonus: bonus.last_daily_bonus_at
            ? {
                lastGrantedAt: bonus.last_daily_bonus_at,
                amountUsd: bonus.daily_bonus_usd,
              }
            : null,
          createdAt: bonus.created_at,
          updatedAt: bonus.updated_at,
        }
      })
    )

    return NextResponse.json({
      bonuses: bonusesWithGameNames,
      count: bonusesWithGameNames.length,
    })
  } catch (error) {
    console.error("[API] Error fetching user bonuses:", error)

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.PERMISSION_DENIED), code: ERROR_CODES.PERMISSION_DENIED },
        { status: 403 }
      )
    }

    await captureApiError(error, "/api/admin/users/bonuses/[userId]", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
