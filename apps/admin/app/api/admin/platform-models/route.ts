import { type NextRequest, NextResponse } from "next/server"
import {
  getPlatformModelTemplates,
  getRecommendedTemplates,
} from "@playkit/db"
import { requireRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"

/**
 * GET — still serves a read-only projection of the (deprecated) DB-backed
 * templates table so external clients that haven't migrated keep functioning.
 * Once routing-table-driven catalogs are universally consumed, this handler
 * can be retired too.
 */
export async function GET(request: NextRequest) {
  try {
    // AI市场对所有开发者开放浏览
    await requireRole([
      "developer",
      "maintainer",
      "administrator",
      "super_admin",
      "creator",
    ])

    const { searchParams } = new URL(request.url)
    const recommended = searchParams.get("recommended")
    const modelType = searchParams.get("type") as
      | "text"
      | "image"
      | "transcription"
      | null

    if (recommended === "true") {
      const templates = await getRecommendedTemplates(modelType || undefined)
      return NextResponse.json(templates)
    }

    const templates = await getPlatformModelTemplates()
    return NextResponse.json(templates)
  } catch (error) {
    console.error(
      "[SERVER] Failed to fetch platform model templates:",
      error,
    )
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

/**
 * Retired by Stage-4 catalog migration. Structural changes (add/remove
 * template) live in `packages/db/src/model-catalog/` — open a PR. Runtime
 * tuning (toggle, weight, failover) goes through the admin (captain) Models
 * page server actions.
 */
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
