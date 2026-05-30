import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import {
  getAllGames,
  deleteGame,
  suspendGame,
  unsuspendGame,
  hostGame,
  unhostGame,
  updateGameDiscountRate,
  createAdminAction,
  getGame,
  enableGameSteamAuth,
  disableGameSteamAuth,
} from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["maintainer", "administrator", "super_admin","creator"])

    const { searchParams } = new URL(request.url)
    const page = Number.parseInt(searchParams.get("page") || "1")
    const limit = Math.min(Number.parseInt(searchParams.get("limit") || "20"), 100)
    const search = searchParams.get("search") || ""

    console.log(`[SERVER] Admin fetching games - user: ${userId}, role: ${userRole}`)

    const result = await getAllGames({ page, limit, search })

    return NextResponse.json(result)
  } catch (error) {
    console.error("[SERVER] Failed to fetch games:", error)
    await captureApiError(error, "/api/admin/games", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_FETCH_GAMES), code: ERROR_CODES.FAILED_TO_FETCH_GAMES }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["administrator", "super_admin", "creator"])

    const { gameId } = await request.json()

    if (!gameId) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.GAME_ID_REQUIRED), code: ERROR_CODES.GAME_ID_REQUIRED }, { status: 400 })
    }

    console.log(`[SERVER] Admin deleting game ${gameId} - user: ${userId}, role: ${userRole}`)

    // 获取游戏信息用于日志记录
    const game = await getGame(gameId)
    
    await deleteGame(gameId, undefined, userId)

    // 记录管理员操作日志
    await createAdminAction(
      userId,
      "delete_game",
      "game",
      gameId,
      {
        game_name: game?.name,
        admin_role: userRole,
      }
    )

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[SERVER] Failed to delete game:", error)
    await captureApiError(error, "/api/admin/games", "DELETE")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_DELETE_GAME), code: ERROR_CODES.FAILED_TO_DELETE_GAME }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["maintainer", "administrator", "super_admin","creator"])

    const { gameId, action, reason, revokeTokens, discountRate } = await request.json()

    if (!gameId || !action) {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.ACTION_REQUIRED), code: ERROR_CODES.ACTION_REQUIRED }, { status: 400 })
    }

    console.log(`[SERVER] Admin ${action} game ${gameId} - user: ${userId}, role: ${userRole}`)

    // 获取游戏信息用于日志记录
    const game = await getGame(gameId)

    let result
    if (action === "suspend") {
      if (!reason) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.REASON_REQUIRED), code: ERROR_CODES.REASON_REQUIRED }, { status: 400 })
      }
      result = await suspendGame(gameId, userId, reason)
      
      // 记录管理员操作日志
      await createAdminAction(
        userId,
        "suspend_game",
        "game",
        gameId,
        {
          game_name: game?.name,
          reason,
          admin_role: userRole,
        }
      )
    } else if (action === "unsuspend") {
      result = await unsuspendGame(gameId, userId)
      
      // 记录管理员操作日志
      await createAdminAction(
        userId,
        "unsuspend_game",
        "game",
        gameId,
        {
          game_name: game?.name,
          admin_role: userRole,
        }
      )
    } else if (action === "host") {
      if (!reason) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.REASON_REQUIRED), code: ERROR_CODES.REASON_REQUIRED }, { status: 400 })
      }
      // Pass the revokeTokens parameter (defaults to false if not provided)
      result = await hostGame(gameId, userId, reason, revokeTokens || false)
      
      // 记录管理员操作日志
      await createAdminAction(
        userId,
        "host_game",
        "game",
        gameId,
        {
          game_name: game?.name,
          reason,
          revoke_tokens: revokeTokens || false,
          admin_role: userRole,
        }
      )
    } else if (action === "unhost") {
      result = await unhostGame(gameId, userId)
      
      // 记录管理员操作日志
      await createAdminAction(
        userId,
        "unhost_game",
        "game",
        gameId,
        {
          game_name: game?.name,
          admin_role: userRole,
        }
      )
    } else if (action === "set_discount_rate") {
      if (typeof discountRate !== "number" || discountRate < 0.01 || discountRate > 10.0) {
        return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_DISCOUNT_RATE), code: ERROR_CODES.INVALID_DISCOUNT_RATE }, { status: 400 })
      }
      result = await updateGameDiscountRate(gameId, discountRate, userId)

      // 记录管理员操作日志
      await createAdminAction(
        userId,
        "update_game_discount",
        "game",
        gameId,
        {
          game_name: game?.name,
          old_discount_rate: game?.discount_rate,
          new_discount_rate: discountRate,
          admin_role: userRole,
        }
      )
    } else if (action === "enable_steam_auth") {
      result = await enableGameSteamAuth(gameId, userId)

      // 记录管理员操作日志
      await createAdminAction(
        userId,
        "enable_steam_auth",
        "game",
        gameId,
        {
          game_name: game?.name,
          admin_role: userRole,
        }
      )
    } else if (action === "disable_steam_auth") {
      result = await disableGameSteamAuth(gameId, userId)

      // 记录管理员操作日志
      await createAdminAction(
        userId,
        "disable_steam_auth",
        "game",
        gameId,
        {
          game_name: game?.name,
          admin_role: userRole,
        }
      )
    } else {
      return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INVALID_ACTION), code: ERROR_CODES.INVALID_ACTION }, { status: 400 })
    }

    return NextResponse.json(result)
  } catch (error) {
    console.error("[SERVER] Failed to update game status:", error)
    await captureApiError(error, "/api/admin/games", "PATCH")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR }, { status: 500 })
  }
}
