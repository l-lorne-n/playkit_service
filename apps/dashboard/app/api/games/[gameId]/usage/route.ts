import { NextRequest, NextResponse } from "next/server"
import { db, model_usage } from "@playkit/db"
import { sql, eq, and, desc, like, notLike } from "@playkit/db/orm"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"
import { getOwnerContext } from "@/utils/owner"
import { requirePlatformRole } from "@/utils/roles"
import { gateGameAccess } from "@/app/api/_lib/game-gate"

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ gameId: string }> }
) {
  try {
    const { userId, userRole } = await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])
    const { ownerId, orgRole } = await getOwnerContext()
    const { gameId } = await context.params
    const gate = await gateGameAccess({
      gameId,
      userId,
      userRole,
      ownerId,
      orgRole,
      scope: "spend:read",
    })
    if (!gate.ok) return gate.response

    const searchParams = request.nextUrl.searchParams
    const limit = parseInt(searchParams.get("limit") || "10")
    const offset = parseInt(searchParams.get("offset") || "0")
    const userType = searchParams.get("userType") as "developer" | "player" | null

    // Build where conditions based on userType filter
    // billed_to starting with "user_" indicates player usage
    // billed_to starting with "org_" or other patterns indicates developer usage
    let whereCondition = eq(model_usage.game_id, gameId)
    if (userType === "player") {
      whereCondition = and(
        eq(model_usage.game_id, gameId),
        like(model_usage.billed_to, "user_%")
      )!
    } else if (userType === "developer") {
      whereCondition = and(
        eq(model_usage.game_id, gameId),
        notLike(model_usage.billed_to, "user_%")
      )!
    }

    // Get usage records from model_usage table
    const records = await db
      .select({
        id: model_usage.id,
        template_id: model_usage.template_id,
        model_name: model_usage.model_name,
        provider: model_usage.provider,
        created_at: model_usage.created_at,
        prompt_tokens: model_usage.prompt_tokens,
        completion_tokens: model_usage.completion_tokens,
        total_tokens: model_usage.total_tokens,
        total_cost_usd: model_usage.total_cost_usd,
      })
      .from(model_usage)
      .where(whereCondition)
      .orderBy(desc(model_usage.created_at))
      .limit(limit)
      .offset(offset)

    // Get total count for pagination with the same filter
    type CountResult = { count: number }
    let totalQueryResult
    if (userType === "player") {
      totalQueryResult = await db.execute<CountResult>(sql`
        SELECT COUNT(*) as count
        FROM model_usage
        WHERE game_id = ${gameId} AND billed_to LIKE 'user_%'
      `)
    } else if (userType === "developer") {
      totalQueryResult = await db.execute<CountResult>(sql`
        SELECT COUNT(*) as count
        FROM model_usage
        WHERE game_id = ${gameId} AND (billed_to IS NULL OR billed_to NOT LIKE 'user_%')
      `)
    } else {
      totalQueryResult = await db.execute<CountResult>(sql`
        SELECT COUNT(*) as count
        FROM model_usage
        WHERE game_id = ${gameId}
      `)
    }

    const total = Number(totalQueryResult.rows[0].count)

    return NextResponse.json({
      records: records,
      total: total
    })
  } catch (error) {
    console.error("Error fetching usage records:", error)
    await captureApiError(error, "/api/games/[gameId]/usage", "GET")
    return NextResponse.json(
      { error: getErrorMessage(ERROR_CODES.INTERNAL_ERROR), code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
