import { type NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getAdminActions } from "@playkit/db"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    const { userId, userRole } = await requirePlatformRole(["maintainer", "administrator", "super_admin","creator"])

    const { searchParams } = new URL(request.url)
    const adminUserId = searchParams.get("adminUserId") || undefined
    const actionType = searchParams.get("actionType") || undefined
    const targetType = searchParams.get("targetType") || undefined
    const limit = Math.min(Number.parseInt(searchParams.get("limit") || "50"), 200)
    const offset = Number.parseInt(searchParams.get("offset") || "0")

    console.log(`[SERVER] Admin fetching actions - user: ${userId}, role: ${userRole}`)
    console.log(`[SERVER] Filters:`, { adminUserId, actionType, targetType, limit, offset })

    const actions = await getAdminActions({
      adminUserId,
      actionType,
      targetType,
      limit,
      offset,
    })

    console.log(`[SERVER] Found ${actions.length} admin actions`)

    return NextResponse.json(actions)
  } catch (error) {
    console.error("[SERVER] Failed to fetch admin actions:", error)
    await captureApiError(error, "/api/admin/actions", "GET")
    return NextResponse.json({ error: getErrorMessage(ERROR_CODES.FAILED_TO_FETCH_ADMIN_ACTIONS), code: ERROR_CODES.FAILED_TO_FETCH_ADMIN_ACTIONS }, { status: 500 })
  }
}
