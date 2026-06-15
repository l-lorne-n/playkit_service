/**
 * 游戏日志 API
 * GET /api/games/[gameId]/logs?limit=20
 *
 * 返回该游戏下、费用归属于当前开发者/组织的日志
 * 仅游戏所有者可以访问
 */

import { NextResponse } from "next/server"
import { getLogsByBilledTo } from "@playkit/db"
import { getOwnerContext } from "@/utils/owner"
import { requirePlatformRole } from "@/utils/roles"
import { gateGameAccess } from "@/app/api/_lib/game-gate"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ gameId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId, orgRole } = await getOwnerContext()
    const { gameId } = await params

    const gate = await gateGameAccess({
      gameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "logs:read",
    })
    if (!gate.ok) return gate.response
    const billedTo = gate.game.owner_id

    // 3. 固定限制 20 条（未来可能作为付费功能开放更多）
    const limit = 20

    // 4. 查询日志 - 只查询费用归属于当前开发者/组织的日志
    // 这意味着：
    // - 开发者计费模式：开发者/组织能看到所有玩家的调用日志
    // - 玩家计费模式：开发者只能看到自己（使用开发者token）的调用日志
    const logs = await getLogsByBilledTo(gameId, billedTo, limit)

    // 5. Sanitize logs — strip prompt content for player-billed requests
    const sanitizedLogs = logs.map((log: any) => {
      if (log.billing_mode === "player" && log.details?.request) {
        return {
          ...log,
          details: {
            ...log.details,
            request: {
              ...log.details.request,
              messages: undefined,
              other_params: undefined,
              prompt: undefined,
              message_count: log.details.request.message_count,
            },
          },
        }
      }
      return log
    })

    // 6. 返回日志列表
    return NextResponse.json({
      logs: sanitizedLogs,
      meta: {
        total: sanitizedLogs.length,
        limit,
        gameId,
        billedTo,
      }
    })
  } catch (error) {
    console.error("[API] Failed to get game logs:", error)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    )
  }
}
