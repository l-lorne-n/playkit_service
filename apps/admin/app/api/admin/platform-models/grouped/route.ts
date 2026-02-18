import { type NextRequest, NextResponse } from "next/server"
import { requireRole } from "@playkit/auth/server"
import { ERROR_CODES } from "@playkit/common/errors"
import { getModelsWithProvidersForAdmin } from "@playkit/db"

/**
 * GET /api/admin/platform-models/grouped
 * Fetch all models with their providers (aggregated view)
 *
 * Query params:
 * - modelType: 'text' | 'image' | 'transcription' | '3d'
 * - isActive: 'true' | 'false'
 * - includeDeleted: 'true' | 'false' (for Deactivated tab)
 * - search: string
 */
export async function GET(request: NextRequest) {
  try {
    await requireRole(["maintainer", "administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const modelType = searchParams.get("modelType") as "text" | "image" | "transcription" | "3d" | null
    const isActiveParam = searchParams.get("isActive")
    const includeDeletedParam = searchParams.get("includeDeleted")
    const search = searchParams.get("search")

    const models = await getModelsWithProvidersForAdmin({
      modelType: modelType || undefined,
      isActive: isActiveParam === "true" ? true : isActiveParam === "false" ? false : undefined,
      includeDeleted: includeDeletedParam === "true",
      search: search || undefined,
    })

    return NextResponse.json(models)
  } catch (error) {
    console.error("[ADMIN] Failed to fetch models with providers:", error)
    if (error instanceof Error && error.message === "Insufficient permissions") {
      return NextResponse.json(
        { error: "Administrator role required", code: ERROR_CODES.AUTH_UNAUTHORIZED },
        { status: 403 }
      )
    }
    return NextResponse.json(
      { error: "Internal server error", code: ERROR_CODES.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
