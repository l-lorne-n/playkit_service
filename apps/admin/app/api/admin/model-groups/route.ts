import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import {
  getProviderGroupsWithStats,
  getAvailableTemplatesForGroup,
} from "@playkit/db"

/**
 * GET — kept for read-only consumers. Stage-4 admin UI does not call this
 * endpoint; it reads `@playkit/db/model-catalog` directly. Other apps may
 * still depend on the DB-shaped projection.
 */
export async function GET(request: NextRequest) {
  try {
    await requireRole([
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])

    const { searchParams } = new URL(request.url)
    const modelType = searchParams.get("modelType") as
      | "text"
      | "image"
      | "transcription"
      | "3d"
      | null
    const availableTemplates =
      searchParams.get("availableTemplates") === "true"

    if (availableTemplates) {
      const templates = await getAvailableTemplatesForGroup(
        modelType || undefined,
      )
      return NextResponse.json(templates)
    }

    const groups = await getProviderGroupsWithStats({
      modelType: modelType || undefined,
    })

    return NextResponse.json(groups)
  } catch (error) {
    console.error("[ADMIN] Failed to fetch model groups:", error)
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

/** Retired by Stage-4 catalog migration. See platform-models route doc. */
export function POST() {
  return new NextResponse(
    JSON.stringify({
      error: "GONE",
      message:
        "DB-direct model edits are retired. Edit packages/db/src/model-catalog/{providers,models}/*.ts and open a PR. Runtime overrides go through admin /(captain)/models server actions.",
    }),
    { status: 410, headers: { "Content-Type": "application/json" } },
  )
}
