import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import {
  getProviderGroupById,
  getGroupTemplatesForAdmin,
} from "@playkit/db"

type RouteContext = {
  params: Promise<{ groupId: string }>
}

/**
 * GET — kept for read-only consumers. Stage-4 admin reads from
 * `@playkit/db/model-catalog`; other apps may still resolve a group projection
 * by id.
 */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    await requireRole([
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])

    const { groupId } = await context.params

    const group = await getProviderGroupById(groupId)
    if (!group) {
      return NextResponse.json(
        { error: "Group not found", code: ERROR_CODES.GROUP_NOT_FOUND },
        { status: 404 },
      )
    }

    const templates = await getGroupTemplatesForAdmin(groupId)

    return NextResponse.json({ ...group, templates })
  } catch (error) {
    console.error("[ADMIN] Failed to fetch group:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        {
          error: "Administrator role required",
          code: ERROR_CODES.AUTH_UNAUTHORIZED,
        },
        { status: 403 },
      )
    }
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 },
    )
  }
}

const RETIRED_BODY = JSON.stringify({
  error: "GONE",
  message:
    "DB-direct model edits are retired. Edit packages/db/src/model-catalog/{providers,models}/*.ts and open a PR. Runtime overrides go through admin /(captain)/models server actions.",
})

const RETIRED_HEADERS = { "Content-Type": "application/json" }

export function PUT() {
  return new NextResponse(RETIRED_BODY, { status: 410, headers: RETIRED_HEADERS })
}

export function DELETE() {
  return new NextResponse(RETIRED_BODY, { status: 410, headers: RETIRED_HEADERS })
}
