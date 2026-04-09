/**
 * 游戏日志 API
 * GET /api/games/[gameId]/logs?limit=20
 *
 * 返回该游戏下、费用归属于当前开发者/组织的日志
 * 仅游戏所有者可以访问
 */

import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"
import { isGameOwner } from "@playkit/db"
import { getLogsByBilledTo } from "@playkit/db"
import { getOwnerContext } from "@/utils/owner"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ gameId: string }> }
) {
  try {
    // 1. 验证用户身份
    const { userId } = await auth()
    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      )
    }

    // Get owner context (organization or personal workspace)
    const { ownerId } = await getOwnerContext()

    const { gameId } = await params

    // 2. 验证游戏所有权
    if (!(await isGameOwner(gameId, ownerId))) {
      return NextResponse.json(
        { error: "Game not found or access denied" },
        { status: 404 }
      )
    }

    // 3. 固定限制 20 条（未来可能作为付费功能开放更多）
    const limit = 20

    // 4. 查询日志 - 只查询费用归属于当前开发者/组织的日志
    // 这意味着：
    // - 开发者计费模式：开发者/组织能看到所有玩家的调用日志
    // - 玩家计费模式：开发者只能看到自己（使用开发者token）的调用日志
    const logs = await getLogsByBilledTo(gameId, ownerId, limit)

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
        billedTo: ownerId,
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
