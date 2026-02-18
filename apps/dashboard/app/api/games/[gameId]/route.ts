import { type NextRequest, NextResponse } from "next/server"
import { updateGame, deleteGame } from "@/lib/database"
import { createLog } from "@/lib/database"
import { requireRole } from "@/utils/roles"
import { requireGameAccess, hasAdminGameAccess } from "@/utils/game-permissions"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { moderateText } from "@/lib/moderation"
import { captureApiError } from "@playkit/common/sentry"
import { getOwnerContext } from "@/utils/owner"

interface RouteParams {
  params: Promise<{ gameId: string }>
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const { userId, userRole } = await requireRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { gameId } = await params
    const { name, description } = await request.json()

    // Get owner context for organization support
    const { ownerId, orgRole } = await getOwnerContext()

    if (!name || typeof name !== "string" || !name.trim()) {
      console.error(`[SERVER] Invalid game name provided by user ${userId} for game ${gameId}`)
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.GAME_NAME_REQUIRED), code: ERROR_CODES.GAME_NAME_REQUIRED },
        { status: 400 },
      )
    }

    // 使用统一的游戏访问权限检查（包含组织内权限）
    const { result, game } = await requireGameAccess(gameId, ownerId, userRole, 'write', { orgRole, userId })
    
    if (!result.allowed) {
      console.error(`[SERVER] Game ${gameId} access denied for user ${userId}: ${result.errorMessage}`)
      return NextResponse.json(
        { error: result.errorMessage, code: result.errorCode },
        { status: result.statusCode || 500 }
      )
    }

    // 内容审核：检查游戏名称和描述
    const textToModerate = description?.trim()
      ? `${name.trim()} ${description.trim()}`
      : name.trim()

    try {
      const moderationResult = await moderateText(textToModerate)
      if (moderationResult.results[0]?.flagged) {
        console.error(`[SERVER] Game content flagged by moderation for user ${userId}, game ${gameId}`)
        return NextResponse.json(
          { error: "Game name or description contains inappropriate content", code: ERROR_CODES.MODERATION_FLAGGED },
          { status: 400 }
        )
      }
    } catch (moderationError) {
      console.error("[SERVER] Moderation check failed:", moderationError)
      // 审核服务失败时，继续更新游戏（可根据策略调整）
    }

    const updatedGame = await updateGame(gameId, { 
      name: name.trim(),
      description: description?.trim() || null
    })

    // 记录日志
    await createLog({
      userId,
      action: "update_game",
      details: {
        old_name: game!.name,
        new_name: name.trim(),
      },
      gameId,
    })

    return NextResponse.json(updatedGame)
  } catch (error) {
    console.error("[SERVER] Failed to update game:", error)
    await captureApiError(error, "/api/games/[gameId]", "PUT")
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
        { status: 403 },
      )
    }
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_UPDATE_GAME), code: ERROR_CODES.FAILED_TO_UPDATE_GAME }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { userId, userRole } = await requireRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { gameId } = await params

    // Get owner context for organization support
    const { ownerId, orgRole } = await getOwnerContext()

    // 使用统一的游戏访问权限检查（删除权限，包含组织内权限）
    const { result } = await requireGameAccess(gameId, ownerId, userRole, 'delete', { orgRole, userId })
    
    if (!result.allowed) {
      return NextResponse.json(
        { error: result.errorMessage, code: result.errorCode },
        { status: result.statusCode || 500 }
      )
    }

    // 检查是否为管理员权限
    const isAdmin = hasAdminGameAccess(userRole)

    if (isAdmin) {
      // 管理员可以删除任意游戏（软删除）
      await deleteGame(gameId, undefined, userId)
    } else {
      // 普通开发者/组织成员只能删除自己未暂停未托管的游戏
      await deleteGame(gameId, ownerId, undefined)
    }

    // 记录日志
    await createLog({
      userId,
      action: "delete_game",
      details: {
        deleted_by_admin: isAdmin,
      },
      gameId,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[SERVER] Failed to delete game:", error)
    await captureApiError(error, "/api/games/[gameId]", "DELETE")

    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.DEVELOPER_ROLE_REQUIRED), code: ERROR_CODES.DEVELOPER_ROLE_REQUIRED },
        { status: 403 },
      )
    }

    // Handle specific deletion restrictions
    if (error instanceof Error && error.message.includes("Cannot delete suspended game")) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.GAME_SUSPENDED), code: ERROR_CODES.GAME_SUSPENDED },
        { status: 403 },
      )
    }

    if (error instanceof Error && error.message.includes("Cannot delete hosted game")) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.GAME_HOSTED), code: ERROR_CODES.GAME_HOSTED },
        { status: 403 },
      )
    }

    if (error instanceof Error && error.message.includes("Game not found or access denied")) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND), code: ERROR_CODES.GAME_NOT_FOUND },
        { status: 404 },
      )
    }

    if (error instanceof Error && error.message.includes("already deleted")) {
      return NextResponse.json(
        { error: getErrorMessage(ERROR_CODES.GAME_NOT_FOUND), code: ERROR_CODES.GAME_NOT_FOUND },
        { status: 404 },
      )
    }

    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_DELETE_GAME), code: ERROR_CODES.FAILED_TO_DELETE_GAME }, { status: 500 })
  }
}
