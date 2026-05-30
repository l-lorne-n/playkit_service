import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getDefaultModelMappings } from "@playkit/db"

/**
 * GET /api/models/default
 * Read-only: returns default model mappings for marketplace display
 */
export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const modelType = searchParams.get("type") as 'text' | 'image' | 'transcription' | null

    const mappings = await getDefaultModelMappings(modelType || undefined)
    return NextResponse.json(mappings)
  } catch (error: any) {
    if (error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }
    console.error("[dashboard] Error fetching default models:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
