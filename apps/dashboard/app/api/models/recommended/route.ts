import { NextRequest, NextResponse } from "next/server"
import { requirePlatformRole } from "@playkit/auth/server"
import { getRecommendedTemplates } from "@playkit/db"

/**
 * GET /api/models/recommended
 * Read-only: returns recommended model templates for marketplace display
 */
export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(["developer", "maintainer", "administrator", "super_admin", "creator"])

    const { searchParams } = new URL(request.url)
    const modelType = searchParams.get("type") as 'text' | 'image' | 'transcription' | 'tts' | '3d' | null

    const templates = await getRecommendedTemplates(modelType || undefined)
    return NextResponse.json(templates)
  } catch (error: any) {
    if (error.message === "Insufficient permissions") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 })
    }
    console.error("[dashboard] Error fetching recommended models:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
